import { allExercises, type Exercise } from '../data/routine';
import type { SetLog, WorkoutLog } from './types';

const exerciseMap = new Map(allExercises().map((e) => [e.id, e]));

export function exerciseById(id: string): Exercise | undefined {
  return exerciseMap.get(id);
}

/** Volumen de una serie = peso × reps (× 2 si las reps son por lado). Solo series de trabajo. */
export function setVolumeKg(s: SetLog): number {
  if (s.isWarmup || s.weightKg === null || s.reps === null) return 0;
  const sides = exerciseMap.get(s.exerciseId)?.perSide ? 2 : 1;
  return s.weightKg * s.reps * sides;
}

export function workoutVolumeKg(w: WorkoutLog): number {
  return w.sets.reduce((acc, s) => acc + setVolumeKg(s), 0);
}

export interface ExercisePoint {
  date: string;
  startedAt: number;
  maxWeightKg: number | null;
  volumeKg: number;
  maxReps: number;
  maxDurationSec: number;
}

/** Historial de un ejercicio: un punto por sesión, del más antiguo al más reciente. */
export function exerciseHistory(workouts: WorkoutLog[], exerciseId: string): ExercisePoint[] {
  return [...workouts]
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((w) => {
      const work = w.sets.filter((s) => s.exerciseId === exerciseId && !s.isWarmup);
      if (!work.length) return null;
      const weights = work.map((s) => s.weightKg).filter((x): x is number => x !== null);
      return {
        date: w.date,
        startedAt: w.startedAt,
        maxWeightKg: weights.length ? Math.max(...weights) : null,
        volumeKg: work.reduce((acc, s) => acc + setVolumeKg(s), 0),
        maxReps: Math.max(0, ...work.map((s) => s.reps ?? 0)),
        maxDurationSec: Math.max(0, ...work.map((s) => s.durationSec ?? 0)),
      };
    })
    .filter((p): p is ExercisePoint => p !== null);
}

export interface PersonalRecord {
  exerciseId: string;
  nameEs: string;
  text: string;
}

/** Récords de una sesión comparada con todas las anteriores (solo series de trabajo). */
export function findRecords(workout: WorkoutLog, previous: WorkoutLog[]): PersonalRecord[] {
  const before = previous.filter((w) => w.id !== workout.id && w.startedAt < workout.startedAt);
  const ids = [...new Set(workout.sets.filter((s) => !s.isWarmup).map((s) => s.exerciseId))];
  const records: PersonalRecord[] = [];
  for (const id of ids) {
    const ex = exerciseMap.get(id);
    const name = ex?.nameEs ?? id;
    const now = workout.sets.filter((s) => s.exerciseId === id && !s.isWarmup);
    const old = before.flatMap((w) => w.sets.filter((s) => s.exerciseId === id && !s.isWarmup));
    if (!old.length) continue; // la primera vez no es récord

    if (ex?.timed) {
      const best = Math.max(0, ...now.map((s) => s.durationSec ?? 0));
      const prev = Math.max(0, ...old.map((s) => s.durationSec ?? 0));
      if (best > prev) records.push({ exerciseId: id, nameEs: name, text: `Mayor tiempo: ${best} s` });
      continue;
    }

    const nowW = Math.max(-1, ...now.map((s) => s.weightKg ?? -1));
    const oldW = Math.max(-1, ...old.map((s) => s.weightKg ?? -1));
    if (nowW > oldW && nowW >= 0) {
      records.push({ exerciseId: id, nameEs: name, text: 'Peso máximo' });
      continue;
    }
    const repsAt = (sets: SetLog[], w: number) => Math.max(0, ...sets.filter((s) => (s.weightKg ?? -1) === w).map((s) => s.reps ?? 0));
    if (nowW === oldW && repsAt(now, nowW) > repsAt(old, oldW)) {
      records.push({ exerciseId: id, nameEs: name, text: `Más reps con el mismo peso (${repsAt(now, nowW)})` });
    }
  }
  return records;
}
