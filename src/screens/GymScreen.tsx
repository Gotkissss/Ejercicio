import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DEFAULT_TEMPO, GYM_SESSIONS, GYM_WARMUP, RIR_REMINDER, WARMUP_SET_REST_SEC, type GymSession } from '../data/routine';
import { newId, useStore } from '../store';
import { useNow } from '../hooks/useNow';
import { useWakeLock } from '../hooks/useWakeLock';
import { buildGymPlan, type GymStep, type SetStep } from '../lib/gymPlan';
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
import { exerciseVideoLinks } from '../lib/videoProvider';
import { Body, MuscleTag } from '../components/Body';
import { HowTo, setsLabel } from '../components/ExerciseSheet';
import { Callout, Clock, Ring, SwitchRow } from '../components/ui';
import { Check, ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, Timer, TrendingUp, Trophy, X, Zap } from 'lucide-react';
import { WeekBanners } from '../components/Banners';

interface Summary {
  workout: WorkoutLog;
  records: PersonalRecord[];
}

/** `start`: arranca de inmediato con las opciones por defecto, sin pasar por Opciones. */
export function GymScreen({ sessionId, start, onExit }: { sessionId: string; start: boolean; onExit: () => void }) {
  const { data, update, week } = useStore();
  const session = GYM_SESSIONS[sessionId];
  const active = data.activeGym?.sessionId === sessionId ? data.activeGym : null;
  const [summary, setSummary] = useState<Summary | null>(null);
  useWakeLock(true);

  const begin = (opts: { deload: boolean; superset: boolean }) => {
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
  };
  // Si hay otra sesión a medias no se arranca sola: se muestra Opciones con el aviso.
  const [autoStart, setAutoStart] = useState(start && !data.activeGym);
  useEffect(() => {
    if (!autoStart) return;
    setAutoStart(false);
    begin({ deload: isDeloadWeek(week), superset: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    if (autoStart) return null;
    return (
      <Setup
        session={session}
        week={week}
        otherActive={data.activeGym && data.activeGym.sessionId !== sessionId ? GYM_SESSIONS[data.activeGym.sessionId]?.title : undefined}
        onCancel={onExit}
        onStart={begin}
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
    <div className="page mode-page has-actionbar">
      <div className="topbar">
        <button className="btn-round" onClick={onCancel} aria-label="Volver">
          <ChevronLeft size={24} />
        </button>
        <div className="topbar-mid">
          <strong>Opciones</strong>
        </div>
        <span />
      </div>
      <div className="stack" style={{ paddingTop: 14 }}>
        <header className="center">
          <h1>{session.title}</h1>
          <p className="muted">
            Unos {session.durationMin} min, {totalSets} series de trabajo
          </p>
        </header>
        {otherActive && (
          <Callout tone="warning">
            Tienes otra sesión a medias (<strong>{otherActive}</strong>). Si empiezas esta, se descartará.
          </Callout>
        )}
        <div className="group">
          <SwitchRow title="Semana de descarga" hint="Mismos ejercicios, la mitad de series." checked={deload} onChange={setDeload} />
          {session.supersets && (
            <SwitchRow
              title="Modo superserie"
              hint={`Haces dos ejercicios seguidos y descansas ${session.supersetRestSec ?? 75} s: ${session.supersets.map(([a, b]) => `${session.exercises[a].nameEs} con ${session.exercises[b].nameEs.toLowerCase()}`).join('; ')}.`}
              checked={superset}
              onChange={setSuperset}
            />
          )}
        </div>
        <WeekBanners week={week} />
        <section className="card">
          <h2>Calentamiento</h2>
          <ul className="rows">
            <li>
              <span className="label">
                {GYM_WARMUP.treadmill.title}
                <span className="sub">{GYM_WARMUP.treadmill.detail}</span>
              </span>
              <span className="muted">{GYM_WARMUP.treadmill.durationSec / 60} min</span>
            </li>
            <li>
              <span className="label">
                {GYM_WARMUP.mobility.title}
                <span className="sub">{GYM_WARMUP.mobility.items.join(', ')}</span>
              </span>
              <span className="muted">{GYM_WARMUP.mobility.durationSec / 60} min</span>
            </li>
          </ul>
        </section>
      </div>
      <div className="actionbar">
        <button
          className="btn btn-blue btn-big btn-block"
          onClick={() => {
            if (otherActive && !confirm(`¿Descartar la sesión en curso (${otherActive})?`)) return;
            onStart({ deload, superset });
          }}
        >
          Empezar gimnasio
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
      else {
        // Sin historial: escala el calentamiento anterior de hoy (8 kg al 50 % → 12 kg al 75 %).
        const ps = plan[i - 1];
        const lg = active.logs[i - 1];
        if (ps?.kind === 'set' && ps.exercise.id === e.id && ps.warmupPercent && lg?.weightKg != null) {
          weight = displayNumber((lg.weightKg * (step.warmupPercent ?? 100)) / ps.warmupPercent, unit);
        }
      }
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
    <div className="page mode-page has-actionbar">
      <div className="topbar">
        <button className="btn-round" onClick={onExit} aria-label="Salir (la sesión queda guardada)">
          <X size={24} />
        </button>
        <div className="topbar-mid">
          <strong aria-label="Tiempo total">{elapsed}</strong>
          <span>{step.kind === 'set' ? `Ejercicio ${step.exerciseIndex + 1} de ${session.exercises.length}` : 'Calentamiento'}</span>
        </div>
        <button
          className="btn btn-quiet"
          onClick={() => {
            if (confirm('¿Terminar la sesión y guardar lo que hiciste?')) finishWorkout(active.logs);
          }}
        >
          Terminar
        </button>
      </div>
      <div className="line" role="progressbar" aria-label="Series hechas" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneCount}>
        <span style={{ width: `${(doneCount / Math.max(1, totalSets)) * 100}%` }} />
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

      <div className="between">
        <button className="btn btn-quiet" disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          <ChevronLeft size={20} /> Anterior
        </button>
        {step.kind === 'set' && (
          <button
            className="btn btn-quiet"
            onClick={() => {
              const pair = active.superset ? session.supersets?.find((p) => p.includes(step.exerciseIndex)) : undefined;
              const group = pair ?? [step.exerciseIndex];
              const next = plan.findIndex((s, k) => k > stepIndex && s.kind === 'set' && !group.includes(s.exerciseIndex));
              if (next === -1) {
                if (confirm('Es el último ejercicio. ¿Terminar la sesión?')) finishWorkout(active.logs);
              } else goTo(next);
            }}
          >
            Saltar ejercicio <ChevronRight size={20} />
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
    <section>
      <header className="center">
        <h1>{step.title}</h1>
        <p className="muted">{step.detail}</p>
      </header>
      <div className="ring-stage ring-big">
        <Ring value={timer ? 1 - progress(timer, now) : 1}>
          <Clock ms={rem} paused={paused} />
        </Ring>
      </div>
      {step.items && (
        <ul className="card rows" style={{ marginBottom: 16, paddingBlock: 6, position: 'relative', zIndex: 1 }}>
          {step.items.map((it) => (
            <li key={it}>
              <span className="label">{it}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="center">
        <button className="btn btn-iris" onClick={onSkip}>
          {timer ? 'Ya terminé' : 'Saltar'}
        </button>
      </div>
      <div className="actionbar">
        {!timer ? (
          <button className="btn btn-blue btn-big btn-block" onClick={onStart}>
            Iniciar
          </button>
        ) : (
          <button className="btn btn-white btn-big btn-block" onClick={onToggle}>
            {paused ? <Play size={22} fill="currentColor" /> : <Pause size={22} fill="currentColor" />} {paused ? 'Seguir' : 'Pausar'}
          </button>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

/** Número grande editable con botones − y + debajo. */
function Stepper({
  label,
  value,
  onChange,
  step,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  inputMode: 'decimal' | 'numeric';
}) {
  const id = useId();
  const bump = (d: number) => {
    const n = parseNumber(value) ?? 0;
    const v = Math.max(0, Math.round((n + d) * 100) / 100);
    onChange(String(v));
  };
  return (
    <div className="stepper">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="stepper-input"
        inputMode={inputMode}
        autoComplete="off"
        placeholder="0"
        value={value}
        // Con muchos dígitos (p. ej. 102.5) el número se achica para caber.
        style={value.length > 3 ? { fontSize: value.length > 4 ? '2.5rem' : '3rem' } : undefined}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => e.target.select()}
      />
      <div className="stepper-btns">
        <button className="btn-round" onClick={() => bump(-step)} aria-label={`Restar ${step} a ${label}`}>
          <Minus size={26} />
        </button>
        <button className="btn-round" onClick={() => bump(step)} aria-label={`Sumar ${step} a ${label}`}>
          <Plus size={26} />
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
  const goingUp = suggestion.kind === 'increase' || suggestion.kind === 'bodyweight-up';

  return (
    <section className="stack" style={{ gap: 18 }}>
      <header className="now">
        <Body muscles={e.muscles} />
        <div className="grow">
          <h1>{e.nameEs}</h1>
          <p className="muted">{e.nameEn}</p>
          <div className="tags">{step.isWarmup ? <span className="tag tag-warm">Calentamiento al {step.warmupPercent} %</span> : e.muscles.map((m) => <MuscleTag key={m} muscle={m} />)}</div>
        </div>
      </header>

      <div className="tiles">
        <div className="tile">
          <strong>{step.isWarmup ? step.targetLabel : e.timed ? `${step.totalOfKind} × ${step.targetSec} s` : setsLabel(e, step.totalOfKind)}</strong>
        </div>
        <div className="tile tile-action grow">
          <span className="row" style={{ gap: 8, paddingLeft: 4 }} title={e.restNote}>
            <Timer size={20} aria-label="Descanso" /> <strong className="iris-text">{formatClock((step.isWarmup ? WARMUP_SET_REST_SEC : e.restSec) * 1000)}</strong>
          </span>
          <a className="tile-btn" href={exerciseVideoLinks(e.nameEn)[0].url} target="_blank" rel="noopener noreferrer" aria-label="Ver video en YouTube">
            <Play size={22} fill="currentColor" />
          </a>
        </div>
      </div>

      {e.timed ? (
        <div className="ring-stage ring-big" style={{ ['--size' as string]: 'min(58vw, 30vh, 240px)', paddingBlock: 52 }}>
          <Ring value={timer ? 1 - progress(timer, now) : 1}>
            <Clock ms={timer ? remainingMs(timer, now) : (step.targetSec ?? 0) * 1000} />
          </Ring>
        </div>
      ) : (
        <div className="steppers">
          {showWeight && (
            <Stepper
              label={unit === 'kg' ? 'Peso en kg' : 'Peso en lb'}
              value={draft.weight}
              step={unit === 'kg' ? 1 : 2.5}
              inputMode="decimal"
              onChange={(v) => setDraft(stepIndex, { weight: v })}
            />
          )}
          <Stepper label={e.perSide ? 'Reps por lado' : 'Reps'} value={draft.reps} step={1} inputMode="numeric" onChange={(v) => setDraft(stepIndex, { reps: v })} />
        </div>
      )}

      {partner && (
        <Callout tone="info">
          <strong>Superserie con {partner.nameEs.toLowerCase()}.</strong> Hazlos seguidos y descansa {session.supersetRestSec ?? 75} s después del par.
        </Callout>
      )}

      <div className={`callout ${goingUp ? 'callout-success' : ''}`}>
        {goingUp ? <TrendingUp size={20} aria-hidden /> : <Zap size={20} aria-hidden />}
        <div>
          {goingUp ? <strong>{suggestion.message}</strong> : suggestion.message} {suggestion.kind !== 'first' && RIR_REMINDER}
        </div>
      </div>

      <div className="sets" role="list" aria-label="Series">
        {rows.map(({ s, i }) => {
          const d = getDraft(i);
          const log = active.logs[i];
          const isCurrent = i === stepIndex;
          const editable = log && !isCurrent;
          const name = s.isWarmup ? `calentamiento ${s.setIndex + 1}` : `serie ${s.setIndex + 1}`;
          return (
            <div key={i} role="listitem" className={`set ${s.isWarmup ? 'warm' : ''} ${showWeight ? '' : 'no-weight'} ${isCurrent ? 'current' : ''} ${log ? 'done' : ''}`}>
              <button className="set-num" onClick={() => onGoTo(i)} aria-label={`Ir a ${name}`} aria-current={isCurrent ? 'step' : undefined}>
                {s.isWarmup ? `${s.warmupPercent}%` : s.setIndex + 1}
              </button>
              {showWeight && (
                <span>
                  {editable ? <input inputMode="decimal" value={d.weight} onChange={(ev) => setDraft(i, { weight: ev.target.value })} aria-label={`Peso, ${name}`} /> : `${d.weight || '–'} `}
                  {unit}
                </span>
              )}
              <span>
                {e.timed ? (
                  `${log?.durationSec ?? s.targetSec} s`
                ) : (
                  <>
                    {editable ? <input inputMode="numeric" value={d.reps} onChange={(ev) => setDraft(i, { reps: ev.target.value })} aria-label={`Reps, ${name}`} /> : `${d.reps || '–'} `}
                    reps
                  </>
                )}
              </span>
              {log && <Check size={22} strokeWidth={3} aria-label="Hecha" />}
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>Tempo</h2>
        <p className="soft">{e.tempo ?? DEFAULT_TEMPO}</p>
        {e.restNote && <p className="muted small">El descanso empieza {e.restNote}.</p>}
      </div>
      <div className="card">
        <HowTo e={e} />
      </div>
      <ExerciseVideos nameEn={e.nameEn} />

      <div className="actionbar">
        {e.timed && !timer ? (
          <button className="btn btn-blue btn-big btn-block" onClick={onStartTimed}>
            Iniciar {step.targetSec} s
          </button>
        ) : (
          <button className={`btn btn-big btn-block log-btn ${step.isWarmup ? 'btn-white' : 'btn-blue'}`} onClick={e.timed ? onStopTimed : onComplete}>
            <span className="count" aria-label={`Serie ${step.setIndex + 1} de ${step.totalOfKind}`}>
              {step.setIndex + 1}/{step.totalOfKind}
            </span>
            <span className="text">Terminé la serie</span>
          </button>
        )}
      </div>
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
  const load =
    next?.kind === 'set' && !next.exercise.timed
      ? [next.exercise.bodyweight || !nextDraft.weight ? null : `${nextDraft.weight} ${unit}`, nextDraft.reps ? `${nextDraft.reps} reps` : null].filter(Boolean).join(' × ')
      : '';
  return (
    <div className="full" role="dialog" aria-modal="true" aria-label={rest.label}>
      <div className="full-in">
        <div className="full-main ring-big" style={{ gap: 64 }}>
          <h1>{warn ? 'Prepárate' : rest.label === 'Transición' ? 'Cambio de ejercicio' : 'Descanso'}</h1>
          <Ring value={1 - progress(rest.countdown, now)} tone={warn ? 'warn' : 'iris'}>
            <Clock ms={rem} />
          </Ring>
          <div className="row center-row">
            <button className="btn" onClick={() => onAdjust(-15_000)}>
              −15 s
            </button>
            <button className="btn" onClick={() => onAdjust(15_000)}>
              +15 s
            </button>
          </div>
        </div>
        {next?.kind === 'set' && (
          <div className="ex-card">
            <Body muscles={next.exercise.muscles} />
            <div className="grow">
              <p className="muted small">
                Sigue {next.isWarmup ? 'el calentamiento' : 'la serie'} {next.setIndex + 1} de {next.totalOfKind}
              </p>
              <h3 style={{ marginBottom: 2 }}>{next.exercise.nameEs}</h3>
              <strong className="iris-text">{load || next.targetLabel}</strong>
            </div>
          </div>
        )}
        <button className="btn btn-blue btn-big btn-block" onClick={onSkip}>
          Saltar descanso
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SummaryView({ summary, unit, session, onDone }: { summary: Summary; unit: WeightUnit; session: GymSession; onDone: () => void }) {
  const w = summary.workout;
  const work = w.sets.filter((s) => !s.isWarmup);
  const byExercise = session.exercises
    .filter((e, i, arr) => arr.findIndex((x) => x.id === e.id) === i)
    .map((e) => ({ e, sets: work.filter((s) => s.exerciseId === e.id) }))
    .filter((x) => x.sets.length);
  return (
    <div className="page has-actionbar">
      <div className="ring-stage">
        <Ring>
          <Check size={52} strokeWidth={2.5} aria-hidden />
        </Ring>
      </div>
      <div className="stack">
        <header className="center">
          <h1>Sesión guardada</h1>
          <p className="muted">{session.title}</p>
        </header>
        <dl className="facts">
          <div>
            <dt>Duración</dt>
            <dd>{formatElapsed(w.endedAt - w.startedAt)}</dd>
          </div>
          <div>
            <dt>Volumen</dt>
            <dd>{formatWeight(workoutVolumeKg(w), unit)}</dd>
          </div>
          <div>
            <dt>Series</dt>
            <dd>{work.length}</dd>
          </div>
        </dl>
        {summary.records.length > 0 && (
          <section className="card">
            <h2>{summary.records.length === 1 ? 'Rompiste un récord' : `Rompiste ${summary.records.length} récords`}</h2>
            <ul className="rows">
              {summary.records.map((r) => (
                <li key={r.exerciseId + r.text}>
                  <span className="label">
                    {r.nameEs}
                    <span className="sub">{r.text}</span>
                  </span>
                  <Trophy size={22} color="#ffd35c" aria-hidden />
                </li>
              ))}
            </ul>
          </section>
        )}
        <ul className="cards">
          {byExercise.map(({ e, sets }) => (
            <li key={e.id} className="ex-card">
              <Body muscles={e.muscles} />
              <div className="grow">
                <h3 style={{ marginBottom: 2 }}>{e.nameEs}</h3>
                <p className="muted small">
                  {sets.map((s) => (s.durationSec != null ? `${s.durationSec} s` : `${s.weightKg != null ? formatWeight(s.weightKg, unit) + ' × ' : ''}${s.reps ?? '–'}`)).join(', ')}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="actionbar">
        <button className="btn btn-blue btn-big btn-block" onClick={onDone}>
          Listo
        </button>
      </div>
    </div>
  );
}
