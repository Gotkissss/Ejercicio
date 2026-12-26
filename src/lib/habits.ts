import { localDate } from './units';

export interface Habit {
  /** Id de la columna en Notion: no cambia aunque renombres el hábito. */
  id: string;
  name: string;
  emoji: string;
  detail: string;
  /** Veces por semana que se busca cumplirlo. */
  goal: number;
}

/** Fecha → ids de los hábitos cumplidos ese día. */
export type HabitDays = Record<string, string[]>;
/** Cambios hechos en el teléfono que todavía no llegan a Notion: "fecha|id" → hecho. */
export type Pending = Record<string, boolean>;

const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDays(iso: string, n: number): string {
  const d = toDate(iso);
  return localDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime());
}

export function mondayOf(iso: string): string {
  return addDays(iso, -((toDate(iso).getDay() + 6) % 7));
}

export const weekOf = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** Semana ISO: la 1 es la que contiene el primer jueves del año. */
export function isoWeek(iso: string): number {
  const thursday = toDate(addDays(mondayOf(iso), 3));
  const first = new Date(thursday.getFullYear(), 0, 1);
  return 1 + Math.floor(Math.round((thursday.getTime() - first.getTime()) / 86_400_000) / 7);
}

const month = (iso: string) => toDate(iso).toLocaleDateString('es', { month: 'short' }).replace('.', '');

/** "21 – 27 dic" o "28 dic – 3 ene". */
export function weekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const [a, b] = [toDate(monday).getDate(), toDate(sunday).getDate()];
  return month(monday) === month(sunday) ? `${a} – ${b} ${month(sunday)}` : `${a} ${month(monday)} – ${b} ${month(sunday)}`;
}

export const pendingKey = (date: string, id: string) => `${date}|${id}`;

export function splitKey(key: string): { date: string; id: string } {
  const at = key.indexOf('|');
  return { date: key.slice(0, at), id: key.slice(at + 1) };
}

export function withMark(days: HabitDays, date: string, id: string, done: boolean): HabitDays {
  const rest = (days[date] ?? []).filter((x) => x !== id);
  return { ...days, [date]: done ? [...rest, id] : rest };
}

/** Lo que se ve: lo último de Notion con los cambios pendientes encima. */
export function applyPending(days: HabitDays, pending: Pending): HabitDays {
  return Object.entries(pending).reduce((acc, [key, done]) => {
    const { date, id } = splitKey(key);
    return withMark(acc, date, id, done);
  }, days);
}

export const countIn = (days: HabitDays, dates: string[], id: string) => dates.filter((d) => days[d]?.includes(id)).length;

/** Hábitos cumplidos un día, contando solo los que existen hoy en Notion. */
export const countDay = (days: HabitDays, date: string, habits: Habit[]) => habits.filter((h) => days[date]?.includes(h.id)).length;
