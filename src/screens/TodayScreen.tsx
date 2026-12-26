import { useState } from 'react';
import { Check, ChevronRight, Clock3, Dumbbell, Layers, SlidersHorizontal, Waves } from 'lucide-react';
import { GYM_SESSIONS, PROGRESSION, SWIM_SESSIONS, WEEK, dayPlan, type Exercise } from '../data/routine';
import type { Muscle } from '../data/muscles';
import { useStore } from '../store';
import { localDate } from '../lib/units';
import { isAdaptationWeek, isDeloadWeek } from '../lib/progression';
import { applyBelt, blockMinutes, expandSwim, totalSwimSec } from '../lib/swim';
import { Body, MuscleTag } from '../components/Body';
import { ExerciseSheet, setsLabel } from '../components/ExerciseSheet';
import { SwimVideos } from '../components/VideoButtons';
import { Ring } from '../components/ui';

const LETTER: Record<number, string> = { 0: 'Dom', 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb' };

/** Fechas de lunes a domingo de la semana actual, en el orden de WEEK. */
function weekDates(): Date[] {
  const d = new Date();
  return WEEK.map((_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + i));
}

type Kind = 'gym' | 'swim';

export function TodayScreen({ onGym, onSwim }: { onGym: (id: string, start: boolean) => void; onSwim: (id: string, start: boolean) => void }) {
  const { data, update, week } = useStore();
  const todayWeekday = new Date().getDay();
  const [weekday, setWeekday] = useState(todayWeekday);
  const [choice, setChoice] = useState<Kind | null>(null);
  const [open, setOpen] = useState<Exercise | null>(null);

  const dates = weekDates();
  const from = localDate(dates[0].getTime());
  const to = localDate(dates[6].getTime());
  const inWeek = (x: { date: string }) => x.date >= from && x.date <= to;
  const gymDone = new Set(data.workouts.filter(inWeek).map((w) => w.sessionId));
  const swimDone = new Set(data.swims.filter(inWeek).map((s) => s.sessionId));

  const plan = dayPlan(weekday);
  const gym = plan.gym ? GYM_SESSIONS[plan.gym] : undefined;
  const swim = plan.swim ? SWIM_SESSIONS[plan.swim] : undefined;
  // Días dobles: primero el gimnasio; cuando ya está hecho, toca la piscina.
  const kind: Kind | null = gym && swim ? (choice ?? (gymDone.has(gym.id) ? 'swim' : 'gym')) : gym ? 'gym' : swim ? 'swim' : null;
  const session = kind === 'gym' ? gym : kind === 'swim' ? swim : undefined;
  const done = kind === 'gym' ? gymDone.has(gym!.id) : kind === 'swim' ? swimDone.has(swim!.id) : false;

  const activeGym = data.activeGym;
  const activeSwim = data.activeSwim && !data.activeSwim.finished ? data.activeSwim : null;
  const isActive = (kind === 'gym' && activeGym?.sessionId === gym!.id) || (kind === 'swim' && activeSwim?.sessionId === swim!.id);

  const pick = (wd: number) => {
    setWeekday(wd);
    setChoice(null);
  };
  const go = (start: boolean) => {
    if (kind === 'gym') onGym(gym!.id, start);
    else if (kind === 'swim') onSwim(swim!.id, start);
  };

  const muscles = gym ? [...new Set<Muscle>(gym.exercises.map((e) => e.muscles[0]))] : [];
  const nextDay = Array.from({ length: 7 }, (_, i) => dayPlan((weekday + 1 + i) % 7)).find((d) => d.gym || d.swim)!;

  const note = isAdaptationWeek(week)
    ? `Semana ${week} de ${PROGRESSION.adaptationWeeks} de adaptación: usa pesos cómodos y enfócate en la técnica.`
    : isDeloadWeek(week)
      ? 'Semana de descarga: mismos ejercicios, la mitad de series.'
      : null;

  // Sesión a medias que no es la que se está viendo.
  const pending =
    activeGym && !(kind === 'gym' && isActive)
      ? { title: GYM_SESSIONS[activeGym.sessionId]?.title ?? 'Gimnasio', resume: () => onGym(activeGym.sessionId, false) }
      : activeSwim && !(kind === 'swim' && isActive)
        ? { title: `Natación: ${SWIM_SESSIONS[activeSwim.sessionId]?.title.toLowerCase() ?? ''}`, resume: () => onSwim(activeSwim.sessionId, false) }
        : null;

  return (
    <div>
      <div className="days" role="group" aria-label="Elegir día">
        {WEEK.map((d, i) => (
          <button
            key={d.weekday}
            className={`day ${d.weekday === todayWeekday ? 'is-today' : ''}`}
            aria-pressed={d.weekday === weekday}
            aria-label={`${d.name} ${dates[i].getDate()}${d.weekday === todayWeekday ? ', hoy' : ''}: ${[d.gym && 'gimnasio', d.swim && 'piscina'].filter(Boolean).join(' y ') || 'descanso'}`}
            onClick={() => pick(d.weekday)}
          >
            <span className="day-name">{LETTER[d.weekday]}</span>
            <span className="day-num">{dates[i].getDate()}</span>
            <span className="day-dots">
              {d.gym && <i className={`dot gym ${gymDone.has(d.gym) ? 'done' : ''}`} />}
              {d.swim && <i className={`dot pool ${swimDone.has(d.swim) ? 'done' : ''}`} />}
            </span>
          </button>
        ))}
      </div>

      <div className="ring-stage">
        {session ? (
          <button className="ring-btn" onClick={() => go(true)} aria-label={`${isActive ? 'Continuar' : 'Empezar'} ${session.title}`}>
            <Ring pulse tone={kind === 'swim' ? 'suave' : 'iris'}>
              {isActive ? 'Continuar' : done ? 'Repetir' : 'Empezar'}
            </Ring>
          </button>
        ) : (
          <Ring tone="descanso">
            <span className="soft">Descanso</span>
          </Ring>
        )}
      </div>

      <div className="stack">
        <header className="center">
          <h1>{session ? session.title : 'Día de descanso'}</h1>
          {done && (
            <p className="row center-row" style={{ color: 'var(--green)', gap: 6 }}>
              <Check size={18} strokeWidth={3} /> Hecha esta semana
            </p>
          )}
          {!session && <p className="muted">Si quieres moverte, camina un rato a paso ligero.</p>}
          {session && !done && note && (
            <p className="muted small" style={{ marginTop: 6, textWrap: 'balance' }}>
              {note}
            </p>
          )}
        </header>

        {gym && swim && (
          <div className="pills" role="group" aria-label="Primero el gimnasio y después la piscina">
            <button className="pill" aria-pressed={kind === 'gym'} onClick={() => setChoice('gym')}>
              {gymDone.has(gym.id) && <Check size={18} strokeWidth={3} />} 1. Gimnasio
            </button>
            <button className="pill" aria-pressed={kind === 'swim'} onClick={() => setChoice('swim')}>
              {swimDone.has(swim.id) && <Check size={18} strokeWidth={3} />} 2. Piscina
            </button>
          </div>
        )}

        {session && (
          <div className="tiles">
            <div className="tile">
              <Clock3 size={20} aria-hidden />
              <strong className="iris-text">{kind === 'gym' ? gym!.durationMin : Math.round(totalSwimSec(expandSwim(swim!)) / 60)} min</strong>
            </div>
            <div className="tile tile-action grow">
              <span className="row" style={{ gap: 8, paddingLeft: 6 }}>
                {kind === 'gym' ? <Dumbbell size={20} aria-hidden /> : <Waves size={20} aria-hidden />}
                {kind === 'gym' ? `${gym!.exercises.length} ejercicios` : `${swim!.blocks.length} bloques`}
              </span>
              <button className="tile-btn" onClick={() => go(false)} aria-label="Opciones de la sesión">
                <SlidersHorizontal size={22} />
              </button>
            </div>
          </div>
        )}

        {pending && (
          <section className="card stack-sm">
            <div>
              <h2>Tienes una sesión a medias</h2>
              <p className="muted">{pending.title}</p>
            </div>
            <div className="row">
              <button className="btn btn-blue grow" onClick={pending.resume}>
                Continuar
              </button>
              <button
                className="btn"
                onClick={() => {
                  if (confirm('¿Descartar la sesión a medias? Se perderá lo que registraste en ella.')) update((d) => ({ ...d, activeGym: null, activeSwim: null }));
                }}
              >
                Descartar
              </button>
            </div>
          </section>
        )}

        {kind === 'gym' && (
          <div className="stack-sm">
            <div className="tags-scroll">
              {muscles.map((m) => (
                <MuscleTag key={m} muscle={m} />
              ))}
            </div>
            <ol className="cards">
              {gym!.exercises.map((e, i) => (
                <li key={`${e.id}-${i}`}>
                  <button className="ex-card" onClick={() => setOpen(e)}>
                    <Body muscles={e.muscles} />
                    <span className="grow">
                      <h3>{e.nameEs}</h3>
                      <span className="ex-meta">
                        <MuscleTag muscle={e.muscles[0]} /> {setsLabel(e)}
                      </span>
                    </span>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}

        {kind === 'swim' && (
          <ol className="cards">
            {swim!.blocks.map((b, i) => (
              <li key={b.id} className="ex-card pool-card">
                <span className="mins">
                  <strong className="iris-text">{blockMinutes(swim!)[i]}</strong>
                  <span>min</span>
                </span>
                <div className="grow">
                  <h3 style={{ marginBottom: 2 }}>{b.name}</h3>
                  <p className="muted small">{applyBelt(b.summary, data.settings.swimBelt)}</p>
                  <SwimVideos videos={b.videos} />
                </div>
              </li>
            ))}
          </ol>
        )}

        {!session && (
          <button className="ex-card" onClick={() => pick(nextDay.weekday)}>
            <span className="mins" aria-hidden>
              <Layers size={28} />
            </span>
            <span className="grow">
              <h3 style={{ marginBottom: 2 }}>Lo que sigue: {nextDay.name.toLowerCase()}</h3>
              <span className="muted small">
                {[nextDay.gym && GYM_SESSIONS[nextDay.gym].title, nextDay.swim && 'piscina'].filter(Boolean).join(' y ')}
              </span>
            </span>
            <ChevronRight size={20} aria-hidden />
          </button>
        )}
      </div>

      {open && <ExerciseSheet exercise={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
