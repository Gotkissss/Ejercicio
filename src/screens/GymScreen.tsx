import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_TEMPO, GYM_SESSIONS, RIR_REMINDER, type GymSession } from '../data/routine';
import { newId, useStore } from '../store';
import { useNow } from '../hooks/useNow';
import { useWakeLock } from '../hooks/useWakeLock';
import { buildGymPlan, describeStep, type GymStep, type SetStep } from '../lib/gymPlan';
import { isDeloadWeek, lastExerciseSets, suggest, weekNumber, type Suggestion } from '../lib/progression';
import {
  adjustCountdown,
  crossedThreshold,
  formatClock,
  formatElapsed,
  pauseCountdown,
  progress,
  remainingMs,
  resumeCountdown,
  startCountdown,
} from '../lib/timer';
import type { ActiveGym, SetDraft, SetLog, WeightUnit, WorkoutLog } from '../lib/types';
import { displayNumber, formatWeight, localDate, parseNumber, toKg } from '../lib/units';
import { cue, unlockAudio } from '../lib/feedback';
import { findRecords, workoutVolumeKg, type PersonalRecord } from '../lib/stats';
import { ExerciseVideos } from '../components/VideoButtons';
import { Callout, ProgressRing, SwitchRow } from '../components/ui';
import { Check, ChevronLeft, ChevronRight, CircleCheck, Equal, Minus, Pause, Play, Plus, SkipForward, Sparkles, Timer, TrendingUp, Trophy, X } from 'lucide-react';
import { WeekBanners } from '../components/Banners';

interface Summary {
  workout: WorkoutLog;
  records: PersonalRecord[];
}

export function GymScreen({ sessionId, onExit }: { sessionId: string; onExit: () => void }) {
  const { data, update, week } = useStore();
  const session = GYM_SESSIONS[sessionId];
  const active = data.activeGym?.sessionId === sessionId ? data.activeGym : null;
  const [summary, setSummary] = useState<Summary | null>(null);
  useWakeLock(true);

  if (!session) {
    return (
      <div className="page">
        <p>Sesión no encontrada.</p>
        <button className="btn" onClick={onExit}>
          Volver
        </button>
      </div>
    );
  }

  if (summary) return <SummaryView summary={summary} unit={data.settings.unit} session={session} onDone={onExit} />;

  if (!active) {
    return (
      <Setup
        session={session}
        week={week}
        otherActive={data.activeGym && data.activeGym.sessionId !== sessionId ? GYM_SESSIONS[data.activeGym.sessionId]?.title : undefined}
        onCancel={onExit}
        onStart={(opts) => {
          unlockAudio();
          update((d) => ({
            ...d,
            activeGym: {
              sessionId,
              startedAt: Date.now(),
              date: localDate(),
              deload: opts.deload,
              superset: opts.superset,
              stepIndex: 0,
              logs: {},
              drafts: {},
              stepTimer: null,
              rest: null,
            },
          }));
        }}
      />
    );
  }

  return <Workout session={session} active={active} onExit={onExit} onFinished={setSummary} />;
}

// ---------------------------------------------------------------------------

function Setup({
  session,
  week,
  otherActive,
  onStart,
  onCancel,
}: {
  session: GymSession;
  week: number;
  otherActive?: string;
  onStart: (o: { deload: boolean; superset: boolean }) => void;
  onCancel: () => void;
}) {
  const [deload, setDeload] = useState(isDeloadWeek(week));
  const [superset, setSuperset] = useState(false);
  const totalSets = session.exercises.reduce((acc, e) => acc + (deload ? Math.ceil(e.sets / 2) : e.sets), 0);
  return (
    <div className="page mode-page">
      <div className="session-bar">
        <button className="btn btn-ghost btn-icon" onClick={onCancel} aria-label="Volver">
          <ChevronLeft size={22} />
        </button>
        <div className="session-title">
          <span className="small muted">Gimnasio · semana {week}</span>
        </div>
        <span style={{ width: 48 }} />
      </div>
      <div className="stack" style={{ paddingTop: 16 }}>
        <div className="page-title" style={{ paddingTop: 0 }}>
          <span className="eyebrow">Preparar sesión</span>
          <h1>{session.title}</h1>
        </div>
        <div className="kpis">
          <div className="kpi">
            <span className="kpi-label">Duración</span>
            <span className="kpi-value">~{session.durationMin}</span>
            <span className="kpi-sub">minutos</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Ejercicios</span>
            <span className="kpi-value">{session.exercises.length}</span>
            <span className="kpi-sub">en orden</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Series</span>
            <span className="kpi-value">{totalSets}</span>
            <span className="kpi-sub">de trabajo</span>
          </div>
        </div>
        <WeekBanners week={week} />
        {otherActive && (
          <Callout tone="warning">
            Tienes otra sesión en curso (<strong>{otherActive}</strong>). Si empiezas esta, se descartará.
          </Callout>
        )}
        <section className="card">
          <h4 style={{ marginTop: 0 }}>Calentamiento · 7 min</h4>
          <ul className="data-list">
            <li>
              <span className="label">
                Caminadora
                <span className="sub">5–5.5 km/h con 8–10 % de inclinación</span>
              </span>
              <span className="value">5 min</span>
            </li>
            <li>
              <span className="label">
                Movilidad
                <span className="sub">10 círculos de brazos, 10 sentadillas sin peso, 10 rotaciones de cadera</span>
              </span>
              <span className="value">2 min</span>
            </li>
          </ul>
          <h4>Ejercicios</h4>
          <ol className="data-list numbered">
            {session.exercises.map((e, i) => (
              <li key={`${e.id}-${i}`}>
                <span className="label">{e.nameEs}</span>
                <span className="value">{deload ? Math.ceil(e.sets / 2) : e.sets} series</span>
              </li>
            ))}
          </ol>
        </section>
        <div className="group">
          <SwitchRow title="Semana de descarga" hint="Mismos ejercicios, la mitad de series." checked={deload} onChange={setDeload} />
          {session.supersets && (
            <SwitchRow
              title="Modo superserie"
              hint={`${session.supersets.map(([a, b]) => `${session.exercises[a].nameEs} + ${session.exercises[b].nameEs}`).join(' · ')}. Ambos seguidos y ${session.supersetRestSec ?? 75} s de descanso tras el par.`}
              checked={superset}
              onChange={setSuperset}
            />
          )}
        </div>
        <button
          className="btn btn-primary btn-block btn-xl"
          onClick={() => {
            if (otherActive && !confirm(`¿Descartar la sesión en curso (${otherActive})?`)) return;
            onStart({ deload, superset });
          }}
        >
          <Play size={20} /> Comenzar sesión
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function defaultDraft(
  i: number,
  step: SetStep,
  plan: GymStep[],
  active: ActiveGym,
  sugg: Suggestion,
  last: ReturnType<typeof lastExerciseSets>,
  unit: WeightUnit,
): SetDraft {
  const e = step.exercise;
  if (e.timed) return { weight: '', reps: '' };
  let weight = '';
  if (!e.bodyweight) {
    if (step.isWarmup) {
      const base = sugg.weightKg ?? sugg.lastWeightKg;
      const lw = last?.warmup.find((s) => s.setIndex === step.setIndex)?.weightKg;
      if (base != null) weight = displayNumber((base * (step.warmupPercent ?? 100)) / 100, unit);
      else if (lw != null) weight = displayNumber(lw, unit);
    } else {
      // Si ya hiciste una serie de trabajo de este ejercicio hoy, usa ese peso.
      let prevToday: SetLog | undefined;
      for (let k = i - 1; k >= 0; k--) {
        const ps = plan[k];
        const lg = active.logs[k];
        if (ps.kind === 'set' && ps.exercise.id === e.id && !ps.isWarmup && lg) {
          prevToday = lg;
          break;
        }
      }
      if (prevToday?.weightKg != null) weight = displayNumber(prevToday.weightKg, unit);
      else if (sugg.kind === 'increase' && sugg.weightKg != null) weight = displayNumber(sugg.weightKg, unit);
      else {
        const ls = last?.work.find((s) => s.setIndex === step.setIndex) ?? last?.work[last.work.length - 1];
        if (ls?.weightKg != null) weight = displayNumber(ls.weightKg, unit);
        else {
          // Sin historial: deduce el peso de trabajo del último calentamiento de hoy (p. ej. 20 kg al 50 % → 40 kg).
          for (let k = i - 1; k >= 0; k--) {
            const ps = plan[k];
            const lg = active.logs[k];
            if (ps.kind === 'set' && ps.exercise.id === e.id && ps.isWarmup && lg?.weightKg != null && ps.warmupPercent) {
              weight = displayNumber((lg.weightKg * 100) / ps.warmupPercent, unit);
              break;
            }
          }
        }
      }
    }
  }
  let reps: string;
  if (step.isWarmup) reps = String(step.targetReps?.max ?? '');
  else if (sugg.kind === 'increase') reps = String(e.reps?.min ?? '');
  else {
    const ls = last?.work.find((s) => s.setIndex === step.setIndex);
    reps = ls?.reps != null ? String(ls.reps) : String(e.reps?.min ?? '');
  }
  return { weight, reps };
}

function Workout({
  session,
  active,
  onExit,
  onFinished,
}: {
  session: GymSession;
  active: ActiveGym;
  onExit: () => void;
  onFinished: (s: Summary) => void;
}) {
  const { data, update } = useStore();
  const { unit, transitionTimer } = data.settings;
  const sessionWeek = weekNumber(data.settings.programStart, active.date);
  const now = useNow(true);

  const plan = useMemo(
    () => buildGymPlan(session, { superset: active.superset, deload: active.deload, transition: transitionTimer, week: sessionWeek }),
    [session, active.superset, active.deload, transitionTimer, sessionWeek],
  );

  const suggestions = useMemo(() => {
    const m = new Map<string, { sugg: Suggestion; last: ReturnType<typeof lastExerciseSets> }>();
    for (const e of session.exercises) {
      if (!m.has(e.id)) m.set(e.id, { sugg: suggest(e, data.workouts, unit, sessionWeek), last: lastExerciseSets(data.workouts, e.id) });
    }
    return m;
  }, [session, data.workouts, unit, sessionWeek]);

  const setActive = (fn: (a: ActiveGym) => ActiveGym) =>
    update((d) => (d.activeGym && d.activeGym.sessionId === active.sessionId ? { ...d, activeGym: fn(d.activeGym) } : d));

  const stepIndex = Math.min(active.stepIndex, plan.length - 1);
  const step = plan[stepIndex];

  const getDraft = (i: number): SetDraft => {
    const st = plan[i];
    if (active.drafts[i]) return active.drafts[i];
    if (st?.kind !== 'set') return { weight: '', reps: '' };
    const s = suggestions.get(st.exercise.id)!;
    return defaultDraft(i, st, plan, active, s.sugg, s.last, unit);
  };

  const buildLog = (i: number, draft: SetDraft, durationSec?: number): SetLog => {
    const st = plan[i] as SetStep;
    const w = parseNumber(draft.weight);
    return {
      exerciseId: st.exercise.id,
      setIndex: st.setIndex,
      isWarmup: st.isWarmup,
      weightKg: w === null ? null : toKg(w, unit),
      reps: st.exercise.timed ? null : parseNumber(draft.reps),
      durationSec,
      completedAt: Date.now(),
    };
  };

  const finishWorkout = (logs: Record<number, SetLog>) => {
    const sets = Object.keys(logs)
      .map(Number)
      .sort((a, b) => a - b)
      .map((k) => logs[k]);
    if (!sets.length) {
      update((d) => ({ ...d, activeGym: null }));
      onExit();
      return;
    }
    const workout: WorkoutLog = {
      id: newId(),
      type: 'gym',
      sessionId: session.id,
      date: active.date,
      startedAt: active.startedAt,
      endedAt: Date.now(),
      deload: active.deload,
      superset: active.superset,
      sets,
    };
    const records = findRecords(workout, data.workouts);
    cue('finish');
    update((d) => ({ ...d, workouts: [...d.workouts, workout], activeGym: null }));
    onFinished({ workout, records });
  };

  const completeSet = (i: number, durationSec?: number) => {
    unlockAudio();
    const st = plan[i];
    if (st.kind !== 'set') return;
    const draft = getDraft(i);
    const log = buildLog(i, draft, durationSec);
    const logs = { ...active.logs, [i]: log };
    if (i >= plan.length - 1) {
      finishWorkout(logs);
      return;
    }
    const t = Date.now();
    setActive((a) => ({
      ...a,
      logs: { ...a.logs, [i]: log },
      drafts: { ...a.drafts, [i]: draft },
      stepIndex: i + 1,
      stepTimer: null,
      rest: st.restAfterSec > 0 ? { countdown: startCountdown(st.restAfterSec * 1000, t), label: st.restLabel, afterStep: i } : null,
    }));
  };

  const goTo = (i: number) =>
    setActive((a) => ({ ...a, stepIndex: Math.max(0, Math.min(plan.length - 1, i)), rest: null, stepTimer: null }));

  const setDraft = (i: number, patch: Partial<SetDraft>) => {
    const next = { ...getDraft(i), ...patch };
    setActive((a) => {
      const logs = { ...a.logs };
      if (logs[i]) logs[i] = { ...buildLog(i, next, logs[i].durationSec), completedAt: logs[i].completedAt };
      return { ...a, drafts: { ...a.drafts, [i]: next }, logs };
    });
  };

  // --- Descanso: aviso a 10 s y fin con beep + vibración ---
  const prevRest = useRef<number | null>(null);
  useEffect(() => {
    const r = active.rest;
    if (!r) {
      prevRest.current = null;
      return;
    }
    const rem = remainingMs(r.countdown, now);
    const prev = prevRest.current;
    if (prev !== null && rem > 0 && crossedThreshold(prev, rem, 10_000)) cue('warn');
    prevRest.current = rem;
    if (rem <= 0 && r.countdown.endAt !== null) {
      prevRest.current = null;
      cue('end');
      setActive((a) => ({ ...a, rest: null }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, active.rest]);

  // --- Temporizador del paso (caminadora, movilidad, plancha) ---
  useEffect(() => {
    const t = active.stepTimer;
    if (!t || t.endAt === null || remainingMs(t, now) > 0) return;
    cue('end');
    if (step.kind === 'timer') {
      const next = plan[stepIndex + 1];
      setActive((a) => ({
        ...a,
        stepIndex: stepIndex + 1,
        // Si sigue otro bloque con temporizador (movilidad), arranca solo.
        stepTimer: next?.kind === 'timer' ? startCountdown(next.durationSec * 1000, t.endAt!) : null,
      }));
    } else {
      completeSet(stepIndex, step.targetSec);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, active.stepTimer]);

  // Cada serie nueva empieza arriba, con el botón principal a la vista.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [stepIndex]);

  const elapsed = formatElapsed(now - active.startedAt);
  const doneCount = Object.keys(active.logs).length;
  const totalSets = plan.filter((s) => s.kind === 'set').length;

  return (
    <div className="page mode-page">
      <div className="session-bar">
        <button className="btn btn-ghost btn-icon" onClick={onExit} aria-label="Salir (la sesión queda guardada)">
          <X size={22} />
        </button>
        <div className="session-title">
          <span className="small muted">{session.title}</span>
          <span className="stopwatch" aria-label="Tiempo total">
            <Timer size={16} /> {elapsed}
          </span>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (confirm('¿Terminar la sesión y guardar lo que hiciste?')) finishWorkout(active.logs);
          }}
        >
          Terminar
        </button>
      </div>

      <div className="progress-wrap">
        <div className="progress-meta">
          <span>Progreso de la sesión</span>
          <span>
            {doneCount}/{totalSets} series
          </span>
        </div>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneCount}>
          <div className="progress-fill" style={{ width: `${(doneCount / Math.max(1, totalSets)) * 100}%` }} />
        </div>
      </div>

      {step.kind === 'timer' ? (
        <TimerStepView
          step={step}
          timer={active.stepTimer}
          now={now}
          onStart={() => {
            unlockAudio();
            setActive((a) => ({ ...a, stepTimer: startCountdown(step.durationSec * 1000, Date.now()) }));
          }}
          onToggle={() =>
            setActive((a) =>
              a.stepTimer
                ? { ...a, stepTimer: a.stepTimer.endAt === null ? resumeCountdown(a.stepTimer, Date.now()) : pauseCountdown(a.stepTimer, Date.now()) }
                : a,
            )
          }
          onSkip={() => goTo(stepIndex + 1)}
        />
      ) : (
        <SetStepView
          plan={plan}
          stepIndex={stepIndex}
          step={step}
          active={active}
          unit={unit}
          now={now}
          suggestion={suggestions.get(step.exercise.id)!.sugg}
          session={session}
          getDraft={getDraft}
          setDraft={setDraft}
          onComplete={() => completeSet(stepIndex)}
          onStartTimed={() => {
            unlockAudio();
            setActive((a) => ({ ...a, stepTimer: startCountdown((step.targetSec ?? 30) * 1000, Date.now()) }));
          }}
          onStopTimed={() => {
            const t = active.stepTimer;
            const secs = t ? Math.round((t.durationMs - remainingMs(t, Date.now())) / 1000) : step.targetSec;
            completeSet(stepIndex, secs);
          }}
          onGoTo={goTo}
        />
      )}

      <div className="step-nav">
        <button className="btn btn-ghost" disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          <ChevronLeft size={18} /> Anterior
        </button>
        {step.kind === 'set' && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              const pair = active.superset ? session.supersets?.find((p) => p.includes(step.exerciseIndex)) : undefined;
              const group = pair ?? [step.exerciseIndex];
              const next = plan.findIndex((s, k) => k > stepIndex && s.kind === 'set' && !group.includes(s.exerciseIndex));
              if (next === -1) {
                if (confirm('Es el último ejercicio. ¿Terminar la sesión?')) finishWorkout(active.logs);
              } else goTo(next);
            }}
          >
            Saltar ejercicio <ChevronRight size={18} />
          </button>
        )}
      </div>

      {active.rest && (
        <RestOverlay
          rest={active.rest}
          now={now}
          next={plan[active.rest.afterStep + 1]}
          nextDraft={getDraft(active.rest.afterStep + 1)}
          unit={unit}
          onAdjust={(delta) =>
            setActive((a) => (a.rest ? { ...a, rest: { ...a.rest, countdown: adjustCountdown(a.rest.countdown, delta, Date.now()) } } : a))
          }
          onSkip={() => setActive((a) => ({ ...a, rest: null }))}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function TimerStepView({
  step,
  timer,
  now,
  onStart,
  onToggle,
  onSkip,
}: {
  step: Extract<GymStep, { kind: 'timer' }>;
  timer: ActiveGym['stepTimer'];
  now: number;
  onStart: () => void;
  onToggle: () => void;
  onSkip: () => void;
}) {
  const rem = timer ? remainingMs(timer, now) : step.durationSec * 1000;
  const paused = timer?.endAt === null;
  return (
    <section className="stack center" style={{ paddingTop: 12 }}>
      <span className="pill pill-warning">Calentamiento</span>
      <h1 className="exercise-name">{step.title}</h1>
      <p className="lead">{step.detail}</p>
      <ProgressRing value={timer ? progress(timer, now) : 0}>
        <span className={`ring-time ${paused ? 'paused' : ''}`}>{formatClock(rem)}</span>
        <span className="small muted">{!timer ? 'Listo para iniciar' : paused ? 'En pausa' : 'Restante'}</span>
      </ProgressRing>
      {step.items && (
        <ul className="checklist">
          {step.items.map((it) => (
            <li key={it}>
              <Check size={18} /> {it}
            </li>
          ))}
        </ul>
      )}
      {!timer ? (
        <button className="btn btn-primary btn-block btn-xl" onClick={onStart}>
          <Play size={20} /> Iniciar {formatClock(step.durationSec * 1000)}
        </button>
      ) : (
        <button className="btn btn-block btn-xl" onClick={onToggle}>
          {paused ? <Play size={20} /> : <Pause size={20} />} {paused ? 'Reanudar' : 'Pausa'}
        </button>
      )}
      <button className="btn btn-ghost btn-block" onClick={onSkip}>
        {timer ? 'Listo, siguiente' : 'Saltar'} <ChevronRight size={18} />
      </button>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Stepper({
  label,
  value,
  onChange,
  step,
  inputMode,
  target,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  inputMode: 'decimal' | 'numeric';
  target?: string;
}) {
  const bump = (d: number) => {
    const n = parseNumber(value) ?? 0;
    const v = Math.max(0, Math.round((n + d) * 100) / 100);
    onChange(String(v));
  };
  return (
    <div className="stepper">
      <div className="stepper-head">
        <span>{label}</span>
        {target && <span className="target">{target}</span>}
      </div>
      <div className="stepper-row">
        <button className="btn stepper-btn" onClick={() => bump(-step)} aria-label={`Menos ${label}`}>
          <Minus size={22} />
        </button>
        <input
          className="stepper-input"
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={label}
        />
        <button className="btn stepper-btn" onClick={() => bump(step)} aria-label={`Más ${label}`}>
          <Plus size={22} />
        </button>
      </div>
    </div>
  );
}

function SetStepView({
  plan,
  stepIndex,
  step,
  active,
  unit,
  now,
  suggestion,
  session,
  getDraft,
  setDraft,
  onComplete,
  onStartTimed,
  onStopTimed,
  onGoTo,
}: {
  plan: GymStep[];
  stepIndex: number;
  step: SetStep;
  active: ActiveGym;
  unit: WeightUnit;
  now: number;
  suggestion: Suggestion;
  session: GymSession;
  getDraft: (i: number) => SetDraft;
  setDraft: (i: number, patch: Partial<SetDraft>) => void;
  onComplete: () => void;
  onStartTimed: () => void;
  onStopTimed: () => void;
  onGoTo: (i: number) => void;
}) {
  const e = step.exercise;
  const rows = plan.map((s, i) => ({ s, i })).filter((r): r is { s: SetStep; i: number } => r.s.kind === 'set' && r.s.exerciseIndex === step.exerciseIndex);
  const draft = getDraft(stepIndex);
  const showWeight = !e.bodyweight && !e.timed;
  const timer = active.stepTimer;
  const pair = active.superset ? session.supersets?.find((p) => p.includes(step.exerciseIndex)) : undefined;
  const partner = pair ? session.exercises[pair[0] === step.exerciseIndex ? pair[1] : pair[0]] : undefined;
  const repsText = e.timed ? `${step.targetSec} s` : e.reps ? (e.reps.min === e.reps.max ? `${e.reps.max}` : `${e.reps.min}–${e.reps.max}`) : '';
  const sets = active.deload ? Math.ceil(e.sets / 2) : e.sets;
  const suggTone = suggestion.kind === 'increase' || suggestion.kind === 'bodyweight-up' ? 'success' : 'info';
  const SuggIcon = suggTone === 'success' ? TrendingUp : suggestion.kind === 'first' ? Sparkles : Equal;
  const rowClass = showWeight ? 'trow' : 'trow cols-3';

  return (
    <section className="stack">
      <div className="exercise-head">
        <div className="step-label">
          <span className="pill">
            Ejercicio {step.exerciseIndex + 1}/{session.exercises.length}
          </span>
          {step.isWarmup ? (
            <span className="pill pill-warning">
              Calentamiento {step.setIndex + 1}/{step.totalOfKind} · {step.warmupPercent} %
            </span>
          ) : (
            <span className="pill pill-primary">
              Serie {step.setIndex + 1} de {step.totalOfKind}
            </span>
          )}
        </div>
        <h1 className="exercise-name">{e.nameEs}</h1>
        <p className="exercise-en">{e.nameEn}</p>
      </div>

      <div className="spec-grid">
        <div className="spec">
          <div className="spec-label">Series × reps</div>
          <div className="spec-value">
            {sets} × {repsText}
            {e.perSide ? ' por lado' : ''}
          </div>
        </div>
        <div className="spec">
          <div className="spec-label">Descanso</div>
          <div className="spec-value">
            {formatClock(e.restSec * 1000)}
            {e.restNote ? <span className="muted small"> · {e.restNote}</span> : null}
          </div>
        </div>
        <div className="spec wide">
          <div className="spec-label">Tempo</div>
          <div className="spec-value">{e.tempo ?? DEFAULT_TEMPO}</div>
        </div>
      </div>

      {partner && (
        <Callout tone="info">
          <strong>Superserie con {partner.nameEs}.</strong> Hazlos seguidos y descansa {session.supersetRestSec ?? 75} s después del par.
        </Callout>
      )}

      <div className={`callout callout-${suggTone}`}>
        <SuggIcon size={18} aria-hidden />
        <div>
          <strong>Sugerencia.</strong> {suggestion.message}
          <div className="small muted" style={{ marginTop: 4 }}>
            {RIR_REMINDER}
          </div>
        </div>
      </div>

      <div className="entry">
        {e.timed ? (
          timer ? (
            <div className="stack center">
              <ProgressRing value={progress(timer, now)}>
                <span className="ring-time">{formatClock(remainingMs(timer, now))}</span>
                <span className="small muted">Objetivo {step.targetSec} s</span>
              </ProgressRing>
              <button className="btn btn-primary btn-block btn-xl" onClick={onStopTimed}>
                <Check size={20} /> Terminé
              </button>
            </div>
          ) : (
            <button className="btn btn-primary btn-block btn-xl" onClick={onStartTimed}>
              <Play size={20} /> Iniciar {step.targetSec} s
            </button>
          )
        ) : (
          <>
            <div className="steppers">
              {showWeight && (
                <Stepper
                  label={`Peso (${unit})`}
                  value={draft.weight}
                  step={unit === 'kg' ? 1 : 2.5}
                  inputMode="decimal"
                  onChange={(v) => setDraft(stepIndex, { weight: v })}
                />
              )}
              <Stepper
                label={e.perSide ? 'Reps por lado' : 'Reps hechas'}
                value={draft.reps}
                step={1}
                inputMode="numeric"
                onChange={(v) => setDraft(stepIndex, { reps: v })}
                target={step.isWarmup ? undefined : `Meta ${step.targetLabel.replace(' reps', '').replace(' por lado', '')}`}
              />
            </div>
            <button className={`btn btn-block btn-xl ${step.isWarmup ? 'btn-warmup' : 'btn-primary'}`} onClick={onComplete}>
              <Check size={22} strokeWidth={2.5} /> Terminé la serie
            </button>
          </>
        )}
      </div>

      <div className="table" role="table" aria-label="Series del ejercicio">
        <div className={`${rowClass} thead`} role="row">
          <span>Serie</span>
          {showWeight && <span>Peso ({unit})</span>}
          <span>{e.timed ? 'Tiempo' : e.perSide ? 'Reps/lado' : 'Reps'}</span>
          <span />
        </div>
        {rows.map(({ s, i }) => {
          const d = getDraft(i);
          const log = active.logs[i];
          const isCurrent = i === stepIndex;
          return (
            <div key={i} role="row" className={`${rowClass} ${s.isWarmup ? 'warmup' : ''} ${isCurrent ? 'current' : ''}`}>
              <button className="set-tag" onClick={() => onGoTo(i)} title="Ir a esta serie">
                {s.isWarmup ? `Calent. ${s.setIndex + 1}` : `Serie ${s.setIndex + 1}`}
                <small>{s.isWarmup ? `${s.warmupPercent} % · no cuenta` : s.targetLabel}</small>
              </button>
              {showWeight &&
                (log && !isCurrent ? (
                  <input className="cell-input" inputMode="decimal" value={d.weight} onChange={(ev) => setDraft(i, { weight: ev.target.value })} aria-label="Peso" />
                ) : (
                  <span className="cell-value">{d.weight || '—'}</span>
                ))}
              {e.timed ? (
                <span className="cell-value">{log?.durationSec != null ? `${log.durationSec} s` : `${s.targetSec} s`}</span>
              ) : log && !isCurrent ? (
                <input className="cell-input" inputMode="numeric" value={d.reps} onChange={(ev) => setDraft(i, { reps: ev.target.value })} aria-label="Reps" />
              ) : (
                <span className="cell-value">{d.reps || '—'}</span>
              )}
              <span className="cell-status" aria-label={log ? 'Hecha' : isCurrent ? 'Actual' : 'Pendiente'}>
                {log ? (
                  <span className="done">
                    <Check size={14} strokeWidth={3} />
                  </span>
                ) : isCurrent ? (
                  <span className="now" />
                ) : null}
              </span>
            </div>
          );
        })}
      </div>

      <ExerciseVideos nameEn={e.nameEn} />

      <details className="card" open>
        <summary>
          Cómo se hace <ChevronRight size={18} className="chev" />
        </summary>
        <ol className="steps">
          {e.instructions.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </details>
      <details className="card">
        <summary>
          Errores comunes <ChevronRight size={18} className="chev" />
        </summary>
        <ul className="steps">
          {e.commonMistakes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

// ---------------------------------------------------------------------------

function RestOverlay({
  rest,
  now,
  next,
  nextDraft,
  unit,
  onAdjust,
  onSkip,
}: {
  rest: NonNullable<ActiveGym['rest']>;
  now: number;
  next: GymStep | undefined;
  nextDraft: SetDraft;
  unit: WeightUnit;
  onAdjust: (deltaMs: number) => void;
  onSkip: () => void;
}) {
  const rem = remainingMs(rest.countdown, now);
  const warn = rem <= 10_000;
  const nextLoad =
    next?.kind === 'set' && !next.exercise.timed
      ? [next.exercise.bodyweight || !nextDraft.weight ? null : `${nextDraft.weight} ${unit}`, nextDraft.reps ? `${nextDraft.reps} reps` : null]
          .filter(Boolean)
          .join(' × ')
      : '';
  return (
    <div className="rest-overlay" role="dialog" aria-label={rest.label}>
      <div className="rest-inner">
        <span className={`pill ${warn ? 'pill-warning' : 'pill-primary'}`} style={{ alignSelf: 'center' }}>
          {rest.label}
        </span>
        <ProgressRing value={progress(rest.countdown, now)} warn={warn}>
          <span className="ring-time" aria-live="polite">
            {formatClock(rem)}
          </span>
          <span className="small muted">{warn ? 'Prepárate' : 'Restante'}</span>
        </ProgressRing>
        <div className="row">
          <button className="btn btn-xl grow" onClick={() => onAdjust(-15_000)}>
            <Minus size={20} /> 15 s
          </button>
          <button className="btn btn-xl grow" onClick={() => onAdjust(15_000)}>
            <Plus size={20} /> 15 s
          </button>
        </div>
        <button className="btn btn-primary btn-block btn-xl" onClick={onSkip}>
          Saltar descanso <SkipForward size={20} />
        </button>
        <div className="next-preview">
          <span className="eyebrow">{rest.label === 'Transición' ? 'Prepara el siguiente ejercicio' : 'Siguiente'}</span>
          <span className="next-title">{describeStep(next)}</span>
          {nextLoad && <span className="next-load">{nextLoad}</span>}
        </div>
        <p className="small muted">{RIR_REMINDER}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SummaryView({ summary, unit, session, onDone }: { summary: Summary; unit: WeightUnit; session: GymSession; onDone: () => void }) {
  const w = summary.workout;
  const volume = workoutVolumeKg(w);
  const work = w.sets.filter((s) => !s.isWarmup);
  const byExercise = session.exercises
    .filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i)
    .map((e) => ({ e, sets: work.filter((s) => s.exerciseId === e.id) }))
    .filter((x) => x.sets.length);
  return (
    <div className="page mode-page">
      <div className="stack" style={{ paddingTop: 24 }}>
        <div className="stack-sm center">
          <span className="icon-tile" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--success-soft)', color: 'var(--success)' }}>
            <CircleCheck size={30} />
          </span>
          <span className="eyebrow">Sesión completada</span>
          <h1>{session.title}</h1>
        </div>
        <div className="kpis two">
          <div className="kpi">
            <span className="kpi-label">Duración</span>
            <span className="kpi-value">{formatElapsed(w.endedAt - w.startedAt)}</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Volumen total</span>
            <span className="kpi-value">{formatWeight(volume, unit)}</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Series de trabajo</span>
            <span className="kpi-value">{work.length}</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Récords</span>
            <span className="kpi-value">{summary.records.length}</span>
          </div>
        </div>
        {summary.records.length > 0 && (
          <section className="card">
            <div className="card-header" style={{ marginBottom: 8 }}>
              <span className="icon-tile" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }} aria-hidden>
                <Trophy size={20} />
              </span>
              <div className="grow">
                <div className="card-title">Récords personales</div>
              </div>
            </div>
            <ul className="data-list">
              {summary.records.map((r) => (
                <li key={r.exerciseId + r.text}>
                  <span className="label">{r.nameEs}</span>
                  <span className="value">{r.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card">
          <h4 style={{ marginTop: 0 }}>Detalle por ejercicio</h4>
          <ul className="data-list">
            {byExercise.map(({ e, sets }) => (
              <li key={e.id}>
                <span className="label">{e.nameEs}</span>
                <span className="value">
                  {sets
                    .map((s) => (s.durationSec != null ? `${s.durationSec} s` : `${s.weightKg != null ? formatWeight(s.weightKg, unit) + ' × ' : ''}${s.reps ?? '—'}`))
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <button className="btn btn-primary btn-block btn-xl" onClick={onDone}>
          Listo
        </button>
      </div>
    </div>
  );
}
