/** Contador de tiempo sin un vicio. Se guarda solo en el teléfono (y en su respaldo). */
export interface Vice {
  id: string;
  name: string;
  /** Desde cuándo se cuenta. */
  since: number;
  /** Racha más larga antes de la actual, en ms. */
  best: number;
  resets: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const GOALS = [1, 3, 7, 14, 30, 60, 90, 180, 365];

export const elapsed = (v: Vice, now: number) => Math.max(0, now - v.since);

/** Número grande, su unidad y lo que sobra: 2 · "días" · "y 4 h". */
export function spell(ms: number): { value: number; unit: string; rest: string } {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / 60_000);
  if (days) return { value: days, unit: days === 1 ? 'día' : 'días', rest: hours ? `y ${hours} h` : '' };
  if (hours) return { value: hours, unit: hours === 1 ? 'hora' : 'horas', rest: minutes ? `y ${minutes} min` : '' };
  return { value: minutes, unit: minutes === 1 ? 'minuto' : 'minutos', rest: '' };
}

export function sayFor(ms: number): string {
  const { value, unit } = spell(ms);
  return `${value} ${unit}`;
}

/** Próxima meta en días y cuánto se ha avanzado desde la anterior (0..1). Después del año, cada año. */
export function nextGoal(ms: number): { days: number; progress: number } {
  const days = ms / DAY;
  const goal = GOALS.find((g) => days < g) ?? (Math.floor(days / 365) + 1) * 365;
  const before = [0, ...GOALS].filter((g) => g < goal && g <= days).at(-1) ?? 0;
  const from = goal > 365 ? goal - 365 : before;
  return { days: goal, progress: (days - from) / (goal - from) };
}

export const restart = (v: Vice, now: number): Vice => ({ ...v, since: now, best: Math.max(v.best, elapsed(v, now)), resets: v.resets + 1 });

/** Fecha y hora local para un <input type="datetime-local">. */
export function toInput(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function isVice(v: unknown): v is Vice {
  const x = v as Vice;
  return !!x && typeof x.id === 'string' && typeof x.name === 'string' && [x.since, x.best, x.resets].every(Number.isFinite);
}
