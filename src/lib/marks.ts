import { useEffect, useSyncExternalStore } from 'react';
import { api, ApiError } from './api';
import { addDays, applyPending, mondayOf, pendingKey, splitKey, withMark, type HabitDays, type Pending } from './habits';
import { localDate } from './units';

/**
 * Cosas que se marcan por día (hábitos, horario). La verdad vive en Notion y el
 * teléfono guarda una copia: cada toque se ve al instante, queda en `pending` y se
 * sube en cuanto hay conexión.
 */
export type MarksStatus = 'loading' | 'ok' | 'offline' | 'no-token' | 'no-password' | 'login' | 'error';

interface Options<Info> {
  storeKey: string;
  path: string;
  /** Lo que acompaña a las marcas (la lista de hábitos, la semana…) cuando aún no hay nada. */
  empty: Info;
  /** true si el servidor sigue preparando algo más nuevo: se vuelve a pedir enseguida. */
  again?: (info: Info) => boolean;
}

const KEEP_DAYS = 120;

export function createMarks<Info extends object>({ storeKey, path, empty, again }: Options<Info>) {
  interface State {
    info: Info;
    days: HabitDays;
    pending: Pending;
    status: MarksStatus;
    message: string;
  }

  const pick = (from: Partial<Info>): Info => Object.fromEntries(Object.entries(empty).map(([k, v]) => [k, from[k as keyof Info] ?? v])) as Info;

  function load(): State {
    let saved: Partial<Info & Pick<State, 'days' | 'pending'>> = {};
    try {
      saved = JSON.parse(localStorage.getItem(storeKey) ?? '{}');
    } catch {
      /* copia dañada: se vuelve a leer */
    }
    return { info: pick(saved), days: saved.days ?? {}, pending: saved.pending ?? {}, status: 'loading', message: '' };
  }

  let state = load();
  let edits = 0; // cambia con cada toque o subida: una lectura que empezó antes ya no sirve
  let flushing: Promise<void> | null = null;
  let watched = mondayOf(localDate());
  const listeners = new Set<() => void>();

  function set(patch: Partial<State>) {
    state = { ...state, ...patch };
    try {
      localStorage.setItem(storeKey, JSON.stringify({ ...state.info, days: state.days, pending: state.pending }));
    } catch {
      /* sin espacio: sigue funcionando con conexión */
    }
    listeners.forEach((fn) => fn());
  }

  function fail(e: unknown) {
    if (e instanceof ApiError) {
      const known = ['no-token', 'no-password', 'login'].includes(e.code);
      set({ status: known ? (e.code as MarksStatus) : 'error', message: e.message });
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
          await api(path, 'PUT', { date, id, done });
        } catch (e) {
          // Ya no existe en Notion: ese cambio no se podrá guardar nunca.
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
  async function sync(monday = watched): Promise<void> {
    watched = monday;
    try {
      await flush();
      const started = edits;
      const from = monday;
      const to = addDays(monday, 6);
      const fresh = await api<Info & { days: HabitDays }>(`${path}?from=${from}&to=${to}`);
      if (edits !== started) return void sync(watched);
      const oldest = addDays(localDate(), -KEEP_DAYS);
      const kept = Object.entries(state.days).filter(([d]) => (d < from || d > to) && d >= oldest);
      const info = pick(fresh);
      set({ info, days: { ...Object.fromEntries(kept), ...fresh.days }, status: 'ok', message: '' });
      if (again?.(info)) setTimeout(() => void sync(), 6000);
    } catch (e) {
      fail(e);
    }
  }

  function toggle(date: string, id: string) {
    const done = !applyPending(state.days, state.pending)[date]?.includes(id);
    edits++;
    set({ pending: { ...state.pending, [pendingKey(date, id)]: done } });
    void flush().then(() => state.status !== 'ok' && void sync(), fail);
  }

  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };

  function useMarks() {
    const s = useSyncExternalStore(subscribe, () => state);
    return { ...s.info, status: s.status, message: s.message, days: applyPending(s.days, s.pending), waiting: Object.keys(s.pending).length };
  }

  /** Al día mientras la app está a la vista. */
  function useSync(monday: string) {
    useEffect(() => {
      const run = () => document.visibilityState === 'visible' && void sync(monday);
      run();
      const timer = setInterval(run, 60_000);
      document.addEventListener('visibilitychange', run);
      window.addEventListener('online', run);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', run);
        window.removeEventListener('online', run);
      };
    }, [monday]);
  }

  /** Al abrir la app, sube lo que se marcó sin internet aunque no se entre a su sección. */
  const flushPending = () => {
    if (Object.keys(state.pending).length) void flush().catch(fail);
  };

  return { useMarks, useSync, sync, toggle, flushPending };
}
