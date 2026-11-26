import type { Countdown } from './types';

/**
 * Temporizadores basados en timestamps. Nunca se cuentan "ticks": el tiempo
 * restante se calcula siempre con Date.now(), así que es exacto aunque la
 * pantalla se apague, el navegador congele la pestaña o se cambie de app.
 */

export function startCountdown(durationMs: number, now: number): Countdown {
  return { durationMs, endAt: now + durationMs, pausedRemainingMs: null };
}

export function remainingMs(c: Countdown, now: number): number {
  const raw = c.endAt === null ? (c.pausedRemainingMs ?? 0) : c.endAt - now;
  // Nunca más que la duración (el "now" de pantalla puede ir unos ms atrasado).
  return Math.min(c.durationMs, Math.max(0, raw));
}

export function isPaused(c: Countdown): boolean {
  return c.endAt === null;
}

export function isFinished(c: Countdown, now: number): boolean {
  return remainingMs(c, now) <= 0;
}

export function pauseCountdown(c: Countdown, now: number): Countdown {
  if (c.endAt === null) return c;
  return { ...c, endAt: null, pausedRemainingMs: remainingMs(c, now) };
}

export function resumeCountdown(c: Countdown, now: number): Countdown {
  if (c.endAt !== null) return c;
  return { ...c, endAt: now + (c.pausedRemainingMs ?? 0), pausedRemainingMs: null };
}

/** Suma o resta tiempo (−15 s / +15 s). Nunca baja de 0. */
export function adjustCountdown(c: Countdown, deltaMs: number, now: number): Countdown {
  const next = Math.max(0, remainingMs(c, now) + deltaMs);
  const durationMs = Math.max(c.durationMs + deltaMs, next);
  if (c.endAt === null) return { ...c, durationMs, pausedRemainingMs: next };
  return { ...c, durationMs, endAt: now + next };
}

/** ¿Se cruzó el umbral (p. ej. 10 s) entre dos lecturas? Sirve para avisos únicos. */
export function crossedThreshold(prevRemainingMs: number, currRemainingMs: number, thresholdMs: number): boolean {
  return prevRemainingMs > thresholdMs && currRemainingMs <= thresholdMs;
}

/** Fracción completada 0..1 (para barras de progreso). */
export function progress(c: Countdown, now: number): number {
  if (c.durationMs <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingMs(c, now) / c.durationMs));
}

/** Formatea milisegundos como m:ss redondeando hacia arriba (un temporizador muestra 0:01 hasta el final). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Formatea una duración transcurrida (redondeo hacia abajo), con horas si hace falta. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s.toString().padStart(2, '0');
  return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
