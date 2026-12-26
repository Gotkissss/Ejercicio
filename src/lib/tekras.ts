import { addDays } from './habits';
import { localDate } from './units';

export interface WorkTask {
  id: string;
  title: string;
  date: string;
  done: boolean;
  tags: { name: string; color: string }[];
  /** Solo en las que asignó tu jefe: cuándo y con qué nota. */
  boss: { at: string; note: string } | null;
}

export interface Shift {
  online: boolean;
  since: string | null;
  sessions: { start: string; end: string | null; unclosed: boolean }[];
}

/** Primero las de tu jefe, luego por fecha. */
const byPriority = (a: WorkTask, b: WorkTask) => Number(!!b.boss) - Number(!!a.boss) || a.date.localeCompare(b.date);

export function groupTasks(tasks: WorkTask[], today: string) {
  const open = tasks.filter((t) => !t.done);
  const later = new Map<string, WorkTask[]>();
  for (const t of open.filter((x) => x.date > today).sort((a, b) => a.date.localeCompare(b.date) || byPriority(a, b))) {
    later.set(t.date, [...(later.get(t.date) ?? []), t]);
  }
  return {
    late: open.filter((t) => t.date < today).sort(byPriority),
    today: [...open.filter((t) => t.date === today).sort(byPriority), ...tasks.filter((t) => t.done && t.date === today)],
    later: [...later].map(([date, items]) => ({ date, items })),
  };
}

/** Milisegundos trabajados hoy, contando la jornada abierta. */
export function workedToday(shift: Shift, now: number): number {
  const today = localDate(now);
  return shift.sessions.reduce((sum, s) => {
    const start = Date.parse(s.start);
    if (s.unclosed || localDate(start) !== today) return sum;
    return sum + Math.max(0, (s.end ? Date.parse(s.end) : now) - start);
  }, 0);
}

export function formatWorked(ms: number): string {
  const min = Math.floor(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, 1)) return 'Mañana';
  if (iso === addDays(today, -1)) return 'Ayer';
  const [y, m, d] = iso.split('-').map(Number);
  const text = new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Tareas de tu jefe que llegaron después de la última vez que abriste la sección. */
export const unseen = (tasks: WorkTask[], seenAt: string) => tasks.filter((t) => t.boss && !t.done && t.boss.at > seenAt);
