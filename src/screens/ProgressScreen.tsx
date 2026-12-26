import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { GYM_SESSIONS, SWIM_SESSIONS, allExercises } from '../data/routine';
import { useStore } from '../store';
import { exerciseHistory, workoutVolumeKg } from '../lib/stats';
import { formatElapsed } from '../lib/timer';
import { formatWeight, fromKg, localDate, roundForUnit } from '../lib/units';
import { BarChart } from '../components/BarChart';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function shortDate(ymd: string): string {
  const [, m, d] = ymd.split('-');
  return `${Number(d)}/${Number(m)}`;
}

function Calendar() {
  const { data } = useStore();
  const [offset, setOffset] = useState(0);
  const base = new Date();
  const first = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // lunes primero
  const today = localDate();

  const gymDays = new Set(data.workouts.map((w) => w.date));
  const swimDays = new Set(data.swims.map((s) => s.date));
  const monthKey = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
  const monthGym = data.workouts.filter((w) => w.date.startsWith(monthKey)).length;
  const monthSwim = data.swims.filter((s) => s.date.startsWith(monthKey)).length;

  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <section className="card">
      <div className="cal-head">
        <button className="btn-round" style={{ background: 'none' }} onClick={() => setOffset(offset - 1)} aria-label="Mes anterior">
          <ChevronLeft size={20} />
        </button>
        <h2 className="capitalize">{first.toLocaleDateString('es', { month: 'long', year: 'numeric' })}</h2>
        <button className="btn-round" style={{ background: 'none' }} onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label="Mes siguiente">
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="calendar">
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-wd">
            {d}
          </span>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <span key={`e${i}`} />;
          const key = `${monthKey}-${String(day).padStart(2, '0')}`;
          const g = gymDays.has(key);
          const s = swimDays.has(key);
          return (
            <span key={key} className={`cal-day ${g ? 'gym' : ''} ${s ? 'pool' : ''} ${key === today ? 'today' : ''}`} title={[g && 'Gimnasio', s && 'Piscina'].filter(Boolean).join(' y ')}>
              {day}
            </span>
          );
        })}
      </div>
      <div className="key">
        <span>
          <i className="swatch gym" /> Gimnasio, {monthGym}
        </span>
        <span>
          <i className="swatch pool" /> Piscina, {monthSwim}
        </span>
      </div>
    </section>
  );
}

export function ProgressScreen() {
  const { data, update } = useStore();
  const unit = data.settings.unit;
  const exercises = useMemo(() => allExercises(), []);
  const withHistory = exercises.filter((e) => data.workouts.some((w) => w.sets.some((s) => s.exerciseId === e.id && !s.isWarmup)));
  const [selected, setSelected] = useState<string>(withHistory[0]?.id ?? exercises[0].id);
  const ex = exercises.find((e) => e.id === selected) ?? exercises[0];
  const history = exerciseHistory(data.workouts, ex.id);

  const totalVolume = data.workouts.reduce((acc, w) => acc + workoutVolumeKg(w), 0);
  const totalMinutes = Math.round([...data.workouts, ...data.swims].reduce((acc, x) => acc + (x.endedAt - x.startedAt), 0) / 60000);

  const recent = [
    ...data.workouts.map((w) => ({
      kind: 'gym' as const,
      id: w.id,
      date: w.date,
      startedAt: w.startedAt,
      title: GYM_SESSIONS[w.sessionId]?.title ?? w.sessionId,
      dur: w.endedAt - w.startedAt,
      extra: formatWeight(workoutVolumeKg(w), unit),
    })),
    ...data.swims.map((s) => ({
      kind: 'swim' as const,
      id: s.id,
      date: s.date,
      startedAt: s.startedAt,
      title: `Natación: ${SWIM_SESSIONS[s.sessionId]?.title ?? s.sessionId}`,
      dur: s.endedAt - s.startedAt,
      extra: `${s.completedSteps}/${s.totalSteps} tramos`,
    })),
  ]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 15);

  const remove = (kind: 'gym' | 'swim', id: string) => {
    if (!confirm('¿Borrar este registro? No se puede deshacer.')) return;
    update((d) => (kind === 'gym' ? { ...d, workouts: d.workouts.filter((w) => w.id !== id) } : { ...d, swims: d.swims.filter((s) => s.id !== id) }));
  };

  const fmtW = (kg: number) => `${roundForUnit(fromKg(kg, unit), unit)} ${unit}`;

  const volume = Math.round(fromKg(totalVolume, unit));

  return (
    <div className="stack">
      <header className="center">
        <h1>Tu progreso</h1>
        {data.workouts.length + data.swims.length === 0 && <p className="muted">Termina tu primera sesión y aquí verás cómo avanzas.</p>}
      </header>

      <dl className="facts">
        <div>
          <dt>Sesiones</dt>
          <dd>{data.workouts.length + data.swims.length}</dd>
        </div>
        <div>
          <dt>Tiempo</dt>
          <dd>{totalMinutes >= 120 ? `${Math.round(totalMinutes / 60)} h` : `${totalMinutes} min`}</dd>
        </div>
        <div>
          <dt>Levantado</dt>
          <dd>{volume >= 10_000 ? `${(volume / 1000).toFixed(1)}k` : volume} {unit}</dd>
        </div>
      </dl>

      <Calendar />

      <section className="card stack-sm">
        <h2>Por ejercicio</h2>
        <select className="select" value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Ejercicio">
          {exercises.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nameEs}
              {withHistory.includes(e) ? '' : ' (sin datos)'}
            </option>
          ))}
        </select>
        {history.length === 0 ? (
          <p className="muted">Registra una serie de este ejercicio para ver su gráfica.</p>
        ) : (
          <div style={{ marginTop: 8 }} key={ex.id}>
            {ex.timed ? (
              <BarChart title="Tiempo máximo" points={history.map((p) => ({ label: shortDate(p.date), value: p.maxDurationSec }))} format={(v) => `${Math.round(v)} s`} />
            ) : ex.bodyweight ? (
              <BarChart title="Reps máximas" points={history.map((p) => ({ label: shortDate(p.date), value: p.maxReps }))} format={(v) => `${Math.round(v)} reps`} />
            ) : (
              <>
                <BarChart
                  title="Peso máximo"
                  points={history.filter((p) => p.maxWeightKg !== null).map((p) => ({ label: shortDate(p.date), value: p.maxWeightKg! }))}
                  format={fmtW}
                />
                <BarChart title="Volumen por sesión" points={history.map((p) => ({ label: shortDate(p.date), value: p.volumeKg }))} format={(v) => formatWeight(v, unit)} />
              </>
            )}
          </div>
        )}
      </section>

      {recent.length > 0 && (
        <section className="card">
          <h2>Sesiones recientes</h2>
          <ul className="rows">
            {recent.map((r) => (
              <li key={r.id}>
                <i className={`swatch ${r.kind === 'gym' ? 'gym' : 'pool'}`} aria-hidden />
                <span className="label">
                  {r.title}
                  <span className="sub">
                    {shortDate(r.date)}, {formatElapsed(r.dur)}, {r.extra}
                  </span>
                </span>
                <button className="btn-round" style={{ background: 'none' }} onClick={() => remove(r.kind, r.id)} aria-label={`Borrar ${r.title} del ${shortDate(r.date)}`}>
                  <Trash2 size={20} color="var(--muted)" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
