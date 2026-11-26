import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Dumbbell, Trash2, Waves } from 'lucide-react';
import { GYM_SESSIONS, SWIM_SESSIONS, allExercises } from '../data/routine';
import { useStore } from '../store';
import { exerciseHistory, workoutVolumeKg } from '../lib/stats';
import { formatElapsed } from '../lib/timer';
import { formatWeight, fromKg, localDate, roundForUnit } from '../lib/units';
import { LineChart } from '../components/LineChart';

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
        <button className="btn btn-ghost btn-icon" onClick={() => setOffset(offset - 1)} aria-label="Mes anterior">
          <ChevronLeft size={20} />
        </button>
        <h3 className="capitalize">{first.toLocaleDateString('es', { month: 'long', year: 'numeric' })}</h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label="Mes siguiente">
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
            <span key={key} className={`cal-day ${g || s ? 'has' : ''} ${key === today ? 'today' : ''}`} title={[g && 'Gym', s && 'Natación'].filter(Boolean).join(' + ')}>
              {day}
              <span className="cal-dots">
                {g && <i className="dot dot-gym" />}
                {s && <i className="dot dot-swim" />}
              </span>
            </span>
          );
        })}
      </div>
      <div className="legend">
        <span>
          <i className="dot dot-gym" /> Gym · {monthGym}
        </span>
        <span>
          <i className="dot dot-swim" /> Natación · {monthSwim}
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
      title: `Natación · ${SWIM_SESSIONS[s.sessionId]?.title ?? s.sessionId}`,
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

  return (
    <div className="stack">
      <div className="page-title">
        <span className="eyebrow">Historial</span>
        <h1>Progreso</h1>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-label">Gym</span>
          <span className="kpi-value">{data.workouts.length}</span>
          <span className="kpi-sub">sesiones</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Natación</span>
          <span className="kpi-value">{data.swims.length}</span>
          <span className="kpi-sub">sesiones</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Tiempo</span>
          <span className="kpi-value">{totalMinutes >= 120 ? `${Math.round(totalMinutes / 60)} h` : totalMinutes}</span>
          <span className="kpi-sub">{totalMinutes >= 120 ? 'en total' : 'minutos'}</span>
        </div>
      </div>
      {totalVolume > 0 && <p className="small muted">Volumen levantado acumulado: {formatWeight(totalVolume, unit)}.</p>}

      <Calendar />

      <section className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <span className="icon-tile" aria-hidden>
            <Dumbbell size={20} />
          </span>
          <div className="grow">
            <div className="card-title">Por ejercicio</div>
            <div className="card-meta">Peso máximo y volumen por sesión</div>
          </div>
        </div>
        <select className="select" value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Ejercicio">
          {exercises.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nameEs}
              {withHistory.includes(e) ? '' : ' (sin datos)'}
            </option>
          ))}
        </select>
        {history.length === 0 ? (
          <p className="small muted" style={{ marginTop: 12 }}>
            Aún no hay series registradas de este ejercicio.
          </p>
        ) : ex.timed ? (
          <>
            <h4>Tiempo máximo</h4>
            <LineChart points={history.map((p) => ({ label: shortDate(p.date), value: p.maxDurationSec }))} format={(v) => `${Math.round(v)} s`} />
          </>
        ) : ex.bodyweight ? (
          <>
            <h4>Reps máximas</h4>
            <LineChart points={history.map((p) => ({ label: shortDate(p.date), value: p.maxReps }))} format={(v) => `${Math.round(v)}`} />
          </>
        ) : (
          <>
            <h4>Peso máximo</h4>
            <LineChart points={history.filter((p) => p.maxWeightKg !== null).map((p) => ({ label: shortDate(p.date), value: p.maxWeightKg! }))} format={fmtW} />
            <h4>Volumen</h4>
            <LineChart points={history.map((p) => ({ label: shortDate(p.date), value: p.volumeKg }))} format={(v) => formatWeight(v, unit)} color="#a78bfa" />
          </>
        )}
      </section>

      <section className="card">
        <h4 style={{ marginTop: 0 }}>Sesiones recientes</h4>
        {recent.length === 0 && <p className="small muted">Todavía no hay sesiones registradas.</p>}
        <ul className="data-list">
          {recent.map((r) => (
            <li key={r.id} style={{ alignItems: 'center' }}>
              <span className={`icon-tile ${r.kind === 'swim' ? 'swim' : ''}`} style={{ width: 34, height: 34, borderRadius: 9 }} aria-hidden>
                {r.kind === 'gym' ? <Dumbbell size={16} /> : <Waves size={16} />}
              </span>
              <span className="label">
                {r.title}
                <span className="sub num">
                  {shortDate(r.date)} · {formatElapsed(r.dur)} · {r.extra}
                </span>
              </span>
              <button className="btn btn-ghost btn-icon" onClick={() => remove(r.kind, r.id)} aria-label="Borrar registro">
                <Trash2 size={18} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
