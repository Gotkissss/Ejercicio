import { useState } from 'react';
import { CircleCheck, Clock, Coffee, Dumbbell, ListOrdered, Play, RotateCcw, Waves } from 'lucide-react';
import { GYM_SESSIONS, RIR_REMINDER, SWIM_SESSIONS, WEEK, dayPlan, type Exercise } from '../data/routine';
import { useStore } from '../store';
import { localDate } from '../lib/units';
import { expandSwim, totalSwimSec, applyBelt } from '../lib/swim';
import { WeekBanners } from '../components/Banners';
import { Callout } from '../components/ui';

const SHORT: Record<number, string> = { 0: 'Dom', 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb' };

function setsLabel(e: Exercise): string {
  if (e.timed) return `${e.sets} × ${e.timed.startSec}–${e.timed.maxSec} s`;
  const r = e.reps!;
  const reps = r.min === r.max ? `${r.max}` : `${r.min}–${r.max}`;
  return `${e.sets} × ${reps}${e.perSide ? '/lado' : ''}`;
}

/** Fechas (YYYY-MM-DD) de lunes a domingo de la semana actual. */
function currentWeekRange(): [string, string] {
  const d = new Date();
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return [localDate(monday.getTime()), localDate(sunday.getTime())];
}

export function TodayScreen({ onStartGym, onStartSwim }: { onStartGym: (id: string) => void; onStartSwim: (id: string) => void }) {
  const { data, update, week } = useStore();
  const todayWeekday = new Date().getDay();
  const [weekday, setWeekday] = useState(todayWeekday);
  const plan = dayPlan(weekday);
  const gym = plan.gym ? GYM_SESSIONS[plan.gym] : undefined;
  const swim = plan.swim ? SWIM_SESSIONS[plan.swim] : undefined;
  const today = localDate();
  const isToday = weekday === todayWeekday;
  const gymDoneToday = isToday && gym && data.workouts.some((w) => w.sessionId === gym.id && w.date === today);
  const swimDoneToday = isToday && swim && data.swims.some((s) => s.sessionId === swim.id && s.date === today);
  const dateLabel = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });

  const [from, to] = currentWeekRange();
  const inWeek = (date: string) => date >= from && date <= to;
  const gymWeek = new Set(data.workouts.filter((w) => inWeek(w.date)).map((w) => w.date)).size;
  const swimWeek = new Set(data.swims.filter((s) => inWeek(s.date)).map((s) => s.date)).size;
  const gymGoal = WEEK.filter((d) => d.gym).length;
  const swimGoal = WEEK.filter((d) => d.swim).length;
  const minutesWeek = Math.round(
    [...data.workouts, ...data.swims].filter((x) => inWeek(x.date)).reduce((acc, x) => acc + (x.endedAt - x.startedAt), 0) / 60000,
  );

  const active = data.activeGym;
  const activeSwim = data.activeSwim && !data.activeSwim.finished ? data.activeSwim : null;
  const swimMin = swim ? Math.round(totalSwimSec(expandSwim(swim)) / 60) : 0;

  return (
    <div className="stack">
      <div className="page-title">
        <span className="eyebrow">Hoy</span>
        <h1 className="capitalize">{dateLabel}</h1>
      </div>

      <div className="kpis" aria-label="Resumen de la semana">
        <div className="kpi">
          <span className="kpi-label">Gym</span>
          <span className="kpi-value">
            {gymWeek}
            <span className="muted small">/{gymGoal}</span>
          </span>
          <div className="meter">
            <span style={{ width: `${Math.min(100, (gymWeek / gymGoal) * 100)}%` }} />
          </div>
        </div>
        <div className="kpi">
          <span className="kpi-label">Natación</span>
          <span className="kpi-value">
            {swimWeek}
            <span className="muted small">/{swimGoal}</span>
          </span>
          <div className="meter swim">
            <span style={{ width: `${Math.min(100, (swimWeek / swimGoal) * 100)}%` }} />
          </div>
        </div>
        <div className="kpi">
          <span className="kpi-label">Minutos</span>
          <span className="kpi-value">{minutesWeek}</span>
          <span className="kpi-sub">esta semana</span>
        </div>
      </div>

      <WeekBanners week={week} />

      {active && (
        <section className="card card-live">
          <div className="card-header">
            <span className="icon-tile" aria-hidden>
              <Dumbbell size={20} />
            </span>
            <div className="grow">
              <span className="eyebrow">Sesión en curso</span>
              <div className="card-title">{GYM_SESSIONS[active.sessionId]?.title ?? 'Gym'}</div>
              <div className="card-meta">
                <span>{Object.keys(active.logs).length} series registradas</span>
              </div>
            </div>
          </div>
          <div className="row">
            <button className="btn btn-primary btn-lg grow" onClick={() => onStartGym(active.sessionId)}>
              <Play size={18} /> Continuar
            </button>
            <button
              className="btn btn-ghost btn-lg"
              onClick={() => {
                if (confirm('¿Descartar la sesión en curso? Se perderán las series de hoy que no hayas terminado.')) {
                  update((d) => ({ ...d, activeGym: null }));
                }
              }}
            >
              Descartar
            </button>
          </div>
        </section>
      )}

      {activeSwim && (
        <section className="card card-live swim">
          <div className="card-header">
            <span className="icon-tile swim" aria-hidden>
              <Waves size={20} />
            </span>
            <div className="grow">
              <span className="eyebrow">Natación en curso</span>
              <div className="card-title">{SWIM_SESSIONS[activeSwim.sessionId]?.title ?? 'Natación'}</div>
            </div>
          </div>
          <div className="row">
            <button className="btn btn-swim btn-lg grow" onClick={() => onStartSwim(activeSwim.sessionId)}>
              <Play size={18} /> Continuar
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => update((d) => ({ ...d, activeSwim: null }))}>
              Descartar
            </button>
          </div>
        </section>
      )}

      <div>
        <div className="section-label" style={{ marginBottom: 8, marginTop: 0 }}>
          <span className="eyebrow">Plan semanal</span>
          {!isToday && (
            <button className="btn btn-ghost btn-sm" onClick={() => setWeekday(todayWeekday)}>
              <RotateCcw size={14} /> Volver a hoy
            </button>
          )}
        </div>
        <div className="seg" role="tablist" aria-label="Elegir día">
          {WEEK.map((d) => (
            <button
              key={d.weekday}
              role="tab"
              aria-selected={weekday === d.weekday}
              aria-label={d.name}
              className={weekday === d.weekday ? 'active' : ''}
              onClick={() => setWeekday(d.weekday)}
            >
              {SHORT[d.weekday]}
              {d.weekday === todayWeekday && <span className="seg-dot" aria-hidden />}
            </button>
          ))}
        </div>
      </div>

      {gym && swim && (
        <Callout tone="info">
          <strong>Día doble.</strong> Primero el gimnasio y después la piscina, en ese orden.
        </Callout>
      )}

      {!gym && !swim && (
        <section className="card">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <span className="icon-tile neutral" aria-hidden>
              <Coffee size={20} />
            </span>
            <div className="grow">
              <span className="eyebrow">{plan.name}</span>
              <div className="card-title">Día de descanso</div>
              <div className="card-meta">{plan.restNote}</div>
            </div>
          </div>
        </section>
      )}

      {gym && (
        <section className="card">
          <div className="card-header">
            <span className="icon-tile" aria-hidden>
              <Dumbbell size={20} />
            </span>
            <div className="grow">
              <span className="eyebrow">{swim ? 'Bloque 1 · Gimnasio' : 'Gimnasio'}</span>
              <div className="card-title">{gym.title}</div>
              <div className="card-meta">
                <span>
                  <Clock size={14} /> ~{gym.durationMin} min
                </span>
                <span>
                  <ListOrdered size={14} /> {gym.exercises.length} ejercicios
                </span>
              </div>
            </div>
            {gymDoneToday && (
              <span className="pill pill-success">
                <CircleCheck size={14} /> Hecho
              </span>
            )}
          </div>
          <ol className="data-list numbered">
            {gym.exercises.map((e, i) => (
              <li key={`${e.id}-${i}`}>
                <span className="label">{e.nameEs}</span>
                <span className="value">{setsLabel(e)}</span>
              </li>
            ))}
          </ol>
          <p className="small muted" style={{ margin: '10px 0 14px' }}>
            Calentamiento: 5 min de caminadora + 2 min de movilidad. {RIR_REMINDER}
          </p>
          <button className="btn btn-primary btn-xl btn-block" onClick={() => onStartGym(gym.id)}>
            <Play size={20} /> {active?.sessionId === gym.id ? 'Continuar gym' : 'Empezar gym'}
          </button>
        </section>
      )}

      {swim && (
        <section className="card">
          <div className="card-header">
            <span className="icon-tile swim" aria-hidden>
              <Waves size={20} />
            </span>
            <div className="grow">
              <span className="eyebrow">{gym ? 'Bloque 2 · Piscina' : 'Piscina'}</span>
              <div className="card-title">Natación · {swim.title}</div>
              <div className="card-meta">
                <span>
                  <Clock size={14} /> {swimMin} min
                </span>
                <span>
                  <ListOrdered size={14} /> {swim.blocks.length} bloques
                </span>
              </div>
            </div>
            {swimDoneToday && (
              <span className="pill pill-success">
                <CircleCheck size={14} /> Hecho
              </span>
            )}
          </div>
          <ol className="data-list numbered" style={{ marginBottom: 14 }}>
            {swim.blocks.map((b) => (
              <li key={b.id}>
                <span className="label">
                  {b.name}
                  <span className="sub">{applyBelt(b.summary, data.settings.swimBelt)}</span>
                </span>
              </li>
            ))}
          </ol>
          <button className="btn btn-swim btn-xl btn-block" onClick={() => onStartSwim(swim.id)}>
            <Play size={20} /> Empezar natación
          </button>
        </section>
      )}
    </div>
  );
}
