import type { Vice } from './vices';
export type WeightUnit = 'kg' | 'lb';

export interface Settings {
  unit: WeightUnit;
  sound: boolean;
  vibration: boolean;
  /** Temporizador de transición de 2 min entre ejercicios. */
  transitionTimer: boolean;
  /** Interruptor de natación: cinturón de nado estático. */
  swimBelt: boolean;
  /** Fecha (YYYY-MM-DD) de inicio del programa, para contar semanas. */
  programStart: string;
}

export interface SetLog {
  exerciseId: string;
  /** Índice de la serie dentro del ejercicio (calentamientos y trabajo cuentan por separado). */
  setIndex: number;
  isWarmup: boolean;
  /** Peso siempre guardado en kg (null = sin peso / peso corporal). */
  weightKg: number | null;
  reps: number | null;
  /** Para ejercicios por tiempo. */
  durationSec?: number;
  completedAt: number;
}

export interface WorkoutLog {
  id: string;
  type: 'gym';
  sessionId: string;
  /** YYYY-MM-DD local */
  date: string;
  startedAt: number;
  endedAt: number;
  deload: boolean;
  superset: boolean;
  sets: SetLog[];
}

export interface SwimLog {
  id: string;
  type: 'swim';
  sessionId: string;
  date: string;
  startedAt: number;
  endedAt: number;
  completedSteps: number;
  totalSteps: number;
  belt: boolean;
}

/** Un temporizador basado en timestamps (exacto aunque la pantalla se apague). */
export interface Countdown {
  durationMs: number;
  /** Momento en que termina (ms epoch). null si está en pausa. */
  endAt: number | null;
  /** Tiempo restante guardado mientras está en pausa. */
  pausedRemainingMs: number | null;
}

export interface SetDraft {
  weight: string;
  reps: string;
}

/** Sesión de gym en curso (se guarda para sobrevivir recargas). */
export interface ActiveGym {
  sessionId: string;
  startedAt: number;
  date: string;
  deload: boolean;
  superset: boolean;
  stepIndex: number;
  /** Logs por índice de paso del plan. */
  logs: Record<number, SetLog>;
  drafts: Record<number, SetDraft>;
  /** Temporizador del paso actual (caminadora, movilidad o ejercicio por tiempo). */
  stepTimer: Countdown | null;
  /** Descanso en curso. */
  rest: { countdown: Countdown; label: string; afterStep: number } | null;
}

export interface ActiveSwim {
  sessionId: string;
  startedAt: number;
  date: string;
  index: number;
  countdown: Countdown;
  finished: boolean;
}

export interface AppData {
  version: 1;
  settings: Settings;
  vices: Vice[];
  workouts: WorkoutLog[];
  swims: SwimLog[];
  activeGym: ActiveGym | null;
  activeSwim: ActiveSwim | null;
}
