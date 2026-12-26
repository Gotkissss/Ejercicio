import { useEffect, useSyncExternalStore } from 'react';
import { addDays, applyPending, mondayOf, pendingKey, splitKey, withMark, type Habit, type HabitDays, type Pending } from './lib/habits';
import { localDate } from './lib/units';

/**
 * Hábitos: la verdad vive en Notion y el teléfono guarda una copia. Cada toque se
 * ve al instante, queda en `pending` y se sube en cuanto hay conexión.
 */
export type HabitsStatus = 'loading' | 'ok' | 'offline' | 'no-token' | 'no-password' | 'login' | 'error';

interface State {
  habits: Habit[];
  days: HabitDays;
  pending: Pending;
  status: HabitsStatus;
  message: string;
}

const STORE_KEY = 'mi-rutina-habitos';
const KEEP_DAYS = 120;

function load(): State {
  const empty: State = { habits: [], days: {}, pending: {}, status: 'loading', message: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<State> | null;
    return saved ? { ...empty, habits: saved.habits ?? [], days: saved.days ?? {}, pending: saved.pending ?? {} } : empty;
  } catch {
    return empty;
  }
}

let state = load();
let edits = 0; // cambia con cada toque o subida: una lectura que empezó antes ya no sirve
let flushing: Promise<void> | null = null;
let watched = mondayOf(localDate());
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ habits: state.habits, days: state.days, pending: state.pending }));
  } catch {
    /* sin espacio: sigue funcionando con conexión */
  }
  listeners.forEach((fn) => fn());
}

class ApiError extends Error {
  constructor(
    readonly http: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/habits${path}`, { credentials: 'same-origin', cache: 'no-store', ...init });
  const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
  if (!res.ok) throw new ApiError(res.status, body.code ?? '', body.error ?? 'No se pudo hablar con el servidor.');
  return body as T;
}

function fail(e: unknown) {
  if (e instanceof ApiError) {
    const known = ['no-token', 'no-password', 'login'].includes(e.code);
    set({ status: known ? (e.code as HabitsStatus) : 'error', message: e.message });
  } else set({ status: 'offline', message: '' });
}

/** Sube los cambios pendientes, uno por uno y en orden. */
function flush(): Promise<void> {
  flushing ??= (async () => {
    for (;;) {
      const key = Object.keys(state.pending)[0];
      if (!key) return;
      const done = state.pending[key];
      const { date, id } = splitKey(key);
      let saved = true;
      try {
        await api('', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, id, done }) });
      } catch (e) {
        // El hábito ya no existe en Notion: ese cambio no se podrá guardar nunca.
        if (!(e instanceof ApiError && (e.http === 404 || e.http === 400))) throw e;
        saved = false;
      }
      edits++;
      const days = saved ? withMark(state.days, date, id, done) : state.days;
      if (state.pending[key] !== done) set({ days });
      else {
        const { [key]: _sent, ...pending } = state.pending;
        set({ days, pending });
      }
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Sube lo pendiente y trae de Notion la semana que se está viendo. */
export async function syncHabits(monday = watched) {
  watched = monday;
  try {
    await flush();
    const started = edits;
    const from = monday;
    const to = addDays(monday, 6);
    const fresh = await api<{ habits: Habit[]; days: HabitDays }>(`?from=${from}&to=${to}`);
    if (edits !== started) return void syncHabits(watched);
    const oldest = addDays(localDate(), -KEEP_DAYS);
    const kept = Object.entries(state.days).filter(([d]) => (d < from || d > to) && (d >= oldest || d > localDate()));
    set({ habits: fresh.habits, days: { ...Object.fromEntries(kept), ...fresh.days }, status: 'ok', message: '' });
  } catch (e) {
    fail(e);
  }
}

export function toggleHabit(date: string, id: string) {
  const done = !applyPending(state.days, state.pending)[date]?.includes(id);
  edits++;
  set({ pending: { ...state.pending, [pendingKey(date, id)]: done } });
  void flush().then(() => state.status !== 'ok' && void syncHabits(), fail);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function useHabits() {
  const s = useSyncExternalStore(subscribe, () => state);
  return { ...s, days: applyPending(s.days, s.pending), waiting: Object.keys(s.pending).length };
}

/** Mantiene los hábitos al día mientras la app está a la vista. */
export function useHabitsSync(monday: string) {
  useEffect(() => {
    const sync = () => document.visibilityState === 'visible' && void syncHabits(monday);
    sync();
    const timer = setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, [monday]);
}

/** Al abrir la app, sube lo que se marcó sin internet aunque no se entre a Hábitos. */
export function flushHabits() {
  if (Object.keys(state.pending).length) void flush().catch(fail);
}
