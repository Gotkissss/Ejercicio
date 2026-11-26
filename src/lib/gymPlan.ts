import {
  GYM_WARMUP,
  TRANSITION_SEC,
  WARMUP_SET_REST_SEC,
  type Exercise,
  type GymSession,
  type RepRange,
} from '../data/routine';
import { timedTargetSec, workSetsPlanned } from './progression';

export interface TimerStep {
  kind: 'timer';
  key: 'treadmill' | 'mobility';
  title: string;
  detail: string;
  items?: string[];
  durationSec: number;
  restAfterSec: number;
  restLabel: string;
}

export interface SetStep {
  kind: 'set';
  exerciseIndex: number;
  exercise: Exercise;
  isWarmup: boolean;
  /** Índice dentro de su tipo: calentamiento 0..n o trabajo 0..n. */
  setIndex: number;
  /** Total de series de su tipo (para "Serie 2 de 4"). */
  totalOfKind: number;
  warmupPercent?: number;
  targetReps: RepRange | null;
  targetSec?: number;
  targetLabel: string;
  restAfterSec: number;
  restLabel: string;
}

export type GymStep = TimerStep | SetStep;

export interface PlanOptions {
  superset: boolean;
  deload: boolean;
  transition: boolean;
  week: number;
}

function targetLabel(e: Exercise, warmupReps?: number, targetSec?: number): string {
  if (warmupReps !== undefined) return `${warmupReps} reps${e.perSide ? ' por lado' : ''}`;
  if (targetSec !== undefined) return `${targetSec} s`;
  const r = e.reps!;
  const base = r.min === r.max ? `${r.max}` : `${r.min}–${r.max}`;
  return `${base} reps${e.perSide ? ' por lado' : ''}`;
}

function setsFor(e: Exercise, exerciseIndex: number, opts: PlanOptions): { warmups: SetStep[]; work: SetStep[] } {
  const warm = e.warmup ?? [];
  const nWork = workSetsPlanned(e, opts.deload);
  const targetSec = e.timed ? timedTargetSec(e, opts.week) : undefined;
  const base = { kind: 'set' as const, exerciseIndex, exercise: e, restAfterSec: 0, restLabel: '' };
  return {
    warmups: warm.map((w, i) => ({
      ...base,
      isWarmup: true,
      setIndex: i,
      totalOfKind: warm.length,
      warmupPercent: w.percent,
      targetReps: { min: w.reps, max: w.reps },
      targetLabel: targetLabel(e, w.reps),
    })),
    work: Array.from({ length: nWork }, (_, i) => ({
      ...base,
      isWarmup: false,
      setIndex: i,
      totalOfKind: nWork,
      targetReps: e.reps ?? null,
      targetSec,
      targetLabel: targetLabel(e, undefined, targetSec),
    })),
  };
}

/** Construye la secuencia completa de la sesión: calentamiento, series y descansos. */
export function buildGymPlan(session: GymSession, opts: PlanOptions): GymStep[] {
  const steps: GymStep[] = [
    {
      kind: 'timer',
      key: 'treadmill',
      title: GYM_WARMUP.treadmill.title,
      detail: GYM_WARMUP.treadmill.detail,
      durationSec: GYM_WARMUP.treadmill.durationSec,
      restAfterSec: 0,
      restLabel: '',
    },
    {
      kind: 'timer',
      key: 'mobility',
      title: GYM_WARMUP.mobility.title,
      detail: 'Movilidad articular antes de empezar.',
      items: GYM_WARMUP.mobility.items,
      durationSec: GYM_WARMUP.mobility.durationSec,
      restAfterSec: 0,
      restLabel: '',
    },
  ];

  const pairs = opts.superset ? (session.supersets ?? []) : [];
  const pairOf = (i: number) => pairs.find((p) => p[0] === i || p[1] === i);
  const pairRest = session.supersetRestSec ?? 75;

  session.exercises.forEach((e, i) => {
    const pair = pairOf(i);
    if (pair && pair[1] === i) return; // ya se agregó junto con su pareja
    if (pair) {
      const a = setsFor(session.exercises[pair[0]], pair[0], opts);
      const b = setsFor(session.exercises[pair[1]], pair[1], opts);
      steps.push(...a.warmups, ...b.warmups);
      const n = Math.max(a.work.length, b.work.length);
      for (let k = 0; k < n; k++) {
        if (a.work[k]) steps.push(a.work[k]);
        if (b.work[k]) steps.push(b.work[k]);
      }
    } else {
      const s = setsFor(e, i, opts);
      steps.push(...s.warmups, ...s.work);
    }
  });

  // Descansos: se calculan mirando el paso siguiente.
  for (let i = 0; i < steps.length; i++) {
    const cur = steps[i];
    const next = steps[i + 1];
    if (cur.kind !== 'set' || !next || next.kind !== 'set') continue;
    const pair = pairOf(cur.exerciseIndex);
    const inSamePair = pair !== undefined && pair.includes(next.exerciseIndex);

    if (next.exerciseIndex === cur.exerciseIndex) {
      cur.restAfterSec = cur.isWarmup ? WARMUP_SET_REST_SEC : cur.exercise.restSec;
      cur.restLabel = 'Descanso';
    } else if (inSamePair && !cur.isWarmup && !next.isWarmup) {
      if (cur.exerciseIndex === pair[0]) {
        cur.restAfterSec = 0; // superserie: directo al segundo ejercicio
        cur.restLabel = 'Sin descanso';
      } else {
        cur.restAfterSec = pairRest;
        cur.restLabel = 'Descanso del par';
      }
    } else if (inSamePair) {
      cur.restAfterSec = WARMUP_SET_REST_SEC;
      cur.restLabel = 'Descanso';
    } else {
      cur.restAfterSec = opts.transition ? TRANSITION_SEC : 0;
      cur.restLabel = 'Transición';
    }
  }
  return steps;
}

/** Texto corto de un paso, para la vista previa "Siguiente". */
export function describeStep(step: GymStep | undefined): string {
  if (!step) return 'Fin de la sesión';
  if (step.kind === 'timer') return `${step.title} · ${Math.round(step.durationSec / 60)} min`;
  const kind = step.isWarmup
    ? `Calentamiento ${step.setIndex + 1}/${step.totalOfKind}`
    : `Serie ${step.setIndex + 1}/${step.totalOfKind}`;
  return `${step.exercise.nameEs} · ${kind} · ${step.targetLabel}`;
}
