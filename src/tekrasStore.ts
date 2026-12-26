import { useEffect, useSyncExternalStore } from 'react';
import { api, ApiError } from './lib/api';
import { changePush, disablePush, enablePush, readPush, type PushPrefs } from './lib/push';
import type { Shift, WorkTask } from './lib/tekras';

/** Trabajo: lo que dice el panel de Tekras, con una copia en el teléfono para verlo sin internet. */
interface State {
  /** null = todavía no se sabe. */
  linked: boolean | null;
  today: string;
  tasks: WorkTask[];
  shift: Shift;
  pushKey: string;
  push: PushPrefs | null;
  /** Última vez que se abrió la sección: lo que llegó después es nuevo. */
  seenAt: string;
  error: string;
  offline: boolean;
}
type Remote = { linked: false } | ({ linked: true } & Pick<State, 'today' | 'tasks' | 'shift' | 'pushKey'>);

const STORE_KEY = 'mi-rutina-tekras';
const initial: State = {
  linked: null,
  today: '',
  tasks: [],
  shift: { online: false, since: null, sessions: [] },
  pushKey: '',
  push: null,
  seenAt: '',
  error: '',
  offline: false,
};

function load(): State {
  try {
    return { ...initial, ...(JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Partial<State>), error: '', offline: false };
  } catch {
    return initial;
  }
}

let state = load();
let edits = 0; // una lectura que empezó antes de un cambio ya no sirve
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* sin espacio: sigue funcionando con conexión */
  }
  listeners.forEach((fn) => fn());
}

function receive(r: Remote) {
  if (!r.linked) set({ ...initial, linked: false, seenAt: state.seenAt });
  else set({ linked: true, today: r.today, tasks: r.tasks, shift: r.shift, pushKey: r.pushKey, error: '', offline: false });
}

function fail(e: unknown) {
  if (e instanceof ApiError && e.code === 'login') return void window.location.reload();
  if (e instanceof ApiError && e.code === 'unlinked') return receive({ linked: false });
  if (e instanceof TypeError) set({ offline: true });
  else set({ error: e instanceof Error ? e.message : 'Algo salió mal.', offline: false });
}

let running: Promise<void> | null = null;
export function syncTekras(refresh = false): Promise<void> {
  running ??= (async () => {
    const started = edits;
    try {
      const remote = await api<Remote>(`/api/tekras${refresh ? '?refresh=1' : ''}`);
      if (edits === started) receive(remote);
      if (remote.linked) set({ push: await readPush(state.push).catch(() => state.push) });
    } catch (e) {
      fail(e);
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Hace un cambio que se ve al instante y se deshace si no se pudo guardar. */
async function change(optimistic: Partial<State>, send: () => Promise<Remote>) {
  const before = { tasks: state.tasks, shift: state.shift };
  edits++;
  set({ ...optimistic, error: '' });
  const mine = edits;
  try {
    const remote = await send();
    if (mine === edits) {
      edits++;
      receive(remote);
    }
  } catch (e) {
    edits++;
    set(before);
    fail(e);
    if (e instanceof TypeError) set({ error: 'Sin conexión: el cambio no se guardó.' });
  }
}

export const setTaskDone = (id: string, done: boolean) =>
  change({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, done } : t)) }, () => api<Remote>('/api/tekras/task', 'PUT', { id, done }));

export const setShift = (start: boolean) =>
  change({ shift: { ...state.shift, online: start, since: start ? new Date().toISOString() : null } }, () => api<Remote>('/api/tekras/shift', 'POST', { action: start ? 'start' : 'stop' }));

export async function linkTekras(key: string) {
  receive(await api<Remote>('/api/tekras/link', 'POST', { key }));
  void syncTekras();
}

export async function unlinkTekras() {
  const endpoint = await disablePush();
  receive(await api<Remote>('/api/tekras/unlink', 'POST', { endpoint }));
}

export async function setPush(prefs: PushPrefs) {
  set({ push: state.push ? await changePush(prefs) : await enablePush(state.pushKey, prefs) });
}

export const markSeen = () => set({ seenAt: new Date().toISOString() });

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useTekras = () => useSyncExternalStore(subscribe, () => state);

/** Al día mientras la app está a la vista: así el punto de "nueva" sale en cualquier sección. */
export function useTekrasSync() {
  useEffect(() => {
    const sync = () => document.visibilityState === 'visible' && void syncTekras();
    sync();
    const timer = setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
    };
  }, []);
}
