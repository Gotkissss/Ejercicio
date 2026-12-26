export interface Slot {
  id: string;
  name: string;
  /** Minutos desde medianoche. */
  start: number;
  end: number;
}

/** Día de la semana (0 = domingo) → color de Notion y actividades. */
export type Week = Partial<Record<number, { color: string; items: Slot[] }>>;

export const minuteOf = (now: number) => {
  const d = new Date(now);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
};

export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${String(Math.floor(min % 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** "42 min", "4 h" o "1 h 05". */
export function lasting(min: number): string {
  const m = Math.max(1, Math.ceil(min));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
}

export function atMinute(items: Slot[], min: number) {
  return {
    current: items.find((i) => min >= i.start && min < i.end) ?? null,
    next: items.find((i) => i.start > min) ?? null,
  };
}
