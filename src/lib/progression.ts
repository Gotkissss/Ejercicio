import { GYM_SESSIONS, PROGRESSION, type Exercise } from '../data/routine';
import type { SetLog, WeightUnit, WorkoutLog } from './types';
import { formatWeight } from './units';

export type SuggestionKind = 'first' | 'increase' | 'same' | 'timed' | 'bodyweight-up' | 'bodyweight-same';

export interface Suggestion {
  kind: SuggestionKind;
  /** Peso sugerido para las series de trabajo (kg). null si no aplica / primera vez. */
  weightKg: number | null;
  /** Extremo alto del rango sugerido al subir (kg). */
  weightMaxKg: number | null;
  /** Peso usado la última vez (kg). */
  lastWeightKg: number | null;
  /** Segundos objetivo (ejercicios por tiempo). */
  targetSec?: number;
  message: string;
}

/** Busca la sesión más reciente en la que se registraron series de trabajo de este ejercicio. */
export function lastExerciseSets(
  workouts: WorkoutLog[],
  exerciseId: string,
): { workout: WorkoutLog; work: SetLog[]; warmup: SetLog[] } | null {
  const sorted = [...workouts].sort((a, b) => b.startedAt - a.startedAt);
  for (const w of sorted) {
    const sets = w.sets.filter((s) => s.exerciseId === exerciseId);
    const work = sets.filter((s) => !s.isWarmup).sort((a, b) => a.setIndex - b.setIndex);
    if (work.length) return { workout: w, work, warmup: sets.filter((s) => s.isWarmup) };
  }
  return null;
}

export function workSetsPlanned(exercise: Exercise, deload: boolean): number {
  return deload ? Math.ceil(exercise.sets / 2) : exercise.sets;
}

/** Objetivo de tiempo de la semana: empieza en startSec y suma weeklyIncrementSec por semana, con tope. */
export function timedTargetSec(exercise: Exercise, week: number): number {
  const t = exercise.timed;
  if (!t) return 0;
  return Math.min(t.maxSec, t.startSec + Math.max(0, week - 1) * t.weeklyIncrementSec);
}

/**
 * Doble progresión: si en la última sesión TODAS las series de trabajo llegaron
 * al tope del rango de reps, sube el peso; si no, mismo peso e intenta más reps.
 * Las series de calentamiento nunca cuentan.
 */
export function suggest(exercise: Exercise, workouts: WorkoutLog[], unit: WeightUnit, week = 1): Suggestion {
  if (exercise.timed) {
    const targetSec = timedTargetSec(exercise, week);
    return {
      kind: 'timed',
      weightKg: null,
      weightMaxKg: null,
      lastWeightKg: null,
      targetSec,
      message: `Objetivo de esta semana: ${targetSec} s por serie (sube ${exercise.timed.weeklyIncrementSec} s cada semana hasta ${exercise.timed.maxSec} s).`,
    };
  }

  const reps = exercise.reps ?? { min: 0, max: 0 };
  const last = lastExerciseSets(workouts, exercise.id);
  const repsLabel = reps.min === reps.max ? `${reps.max}` : `${reps.min}–${reps.max}`;

  if (!last) {
    return {
      kind: 'first',
      weightKg: null,
      weightMaxKg: null,
      lastWeightKg: null,
      message: exercise.bodyweight
        ? `Primera vez: haz ${repsLabel} reps con buena técnica.`
        : `Primera vez: elige un peso cómodo con el que llegues a ${repsLabel} reps dejando 1–2 en reserva.`,
    };
  }

  // Las series esperadas son las del día en que se hizo: un mismo ejercicio puede llevar 4 series un día y 3 otro.
  const planned = GYM_SESSIONS[last.workout.sessionId]?.exercises.find((e) => e.id === exercise.id) ?? exercise;
  const expected = workSetsPlanned(planned, last.workout.deload);
  const allTop = last.work.length >= expected && last.work.every((s) => (s.reps ?? 0) >= reps.max);

  if (exercise.bodyweight) {
    return allTop
      ? {
          kind: 'bodyweight-up',
          weightKg: null,
          weightMaxKg: null,
          lastWeightKg: null,
          message: `Llegaste a ${reps.max} en todas: hazlo más difícil (más lento o con pausa) manteniendo la técnica.`,
        }
      : {
          kind: 'bodyweight-same',
          weightKg: null,
          weightMaxKg: null,
          lastWeightKg: null,
          message: `Intenta llegar a ${reps.max} reps en todas las series.`,
        };
  }

  const weights = last.work.map((s) => s.weightKg).filter((w): w is number => w !== null);
  const lastWeightKg = weights.length ? Math.max(...weights) : null;

  if (lastWeightKg === null) {
    return {
      kind: 'first',
      weightKg: null,
      weightMaxKg: null,
      lastWeightKg: null,
      message: `No hay peso registrado: elige uno con el que llegues a ${repsLabel} reps (RIR 1–2).`,
    };
  }

  if (allTop) {
    const inc = PROGRESSION.increments[exercise.progression];
    const lo = lastWeightKg + inc.min;
    const hi = lastWeightKg + inc.max;
    return {
      kind: 'increase',
      weightKg: lo,
      weightMaxKg: hi,
      lastWeightKg,
      message: `¡Completaste ${reps.max} reps en todas las series! Sube a ${formatWeight(lo, unit)}–${formatWeight(hi, unit)} y vuelve a empezar desde ${reps.min} reps.`,
    };
  }

  return {
    kind: 'same',
    weightKg: lastWeightKg,
    weightMaxKg: null,
    lastWeightKg,
    message: `Mismo peso (${formatWeight(lastWeightKg, unit)}) e intenta más reps: la meta es ${reps.max} en todas las series.`,
  };
}

// ---------- Semanas del programa ----------

function parseLocalDate(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/** Semana del programa (1 = primera) según la fecha de inicio. */
export function weekNumber(programStart: string, today: string): number {
  const days = Math.floor((parseLocalDate(today) - parseLocalDate(programStart)) / 86_400_000);
  return Math.max(1, Math.floor(days / 7) + 1);
}

export function isAdaptationWeek(week: number): boolean {
  return week <= PROGRESSION.adaptationWeeks;
}

/** Tras N semanas de entrenamiento se sugiere 1 de descarga: con N = 8 → semanas 9, 18, 27... */
export function isDeloadWeek(week: number): boolean {
  const cycle = PROGRESSION.trainingWeeksBeforeDeload + 1;
  return week % cycle === 0;
}
