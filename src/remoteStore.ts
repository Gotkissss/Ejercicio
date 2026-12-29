import { useEffect, useSyncExternalStore } from 'react';
import { api, ApiError } from './lib/api';
import { cleanKey, createChannel, type Channel, type PcState } from './lib/remote';

/** Conexión con la compu. Solo existe mientras la sección Control está abierta y a la vista. */
interface State {
  paired: boolean;
  /** connecting: hablando con el servidor · away: la compu no está · on: lista · taken: abierta en otro teléfono */
  status: 'connecting' | 'away' | 'on' | 'taken';
  pc: PcState | null;
  /** Momento en que llegó `pc`, para avanzar el tiempo de lo que suena. */
  at: number;
  error: string;
}

const KEY = 'mi-rutina-control';
const readKey = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

let state: State = { paired: readKey() !== '', status: 'connecting', pc: null, at: 0, error: '' };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export const useRemote = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );

interface Answer {
  data: unknown;
  extra: Uint8Array<ArrayBuffer>;
}
const waiting = new Map<number, { ok: (a: Answer) => void; fail: (e: Error) => void; timer: number }>();
let ids = 0;
let ws: WebSocket | null = null;
let channel: Channel | null = null;
let outbox: Promise<unknown> = Promise.resolve();
let retry = 0;
let wait = 1000;
let wanted = false;

function dropAll(why: string) {
  for (const w of waiting.values()) {
    window.clearTimeout(w.timer);
    w.fail(new Error(why));
  }
  waiting.clear();
}

function close() {
  window.clearTimeout(retry);
  const old = ws;
  ws = null;
  old?.close();
  dropAll('Se perdió la conexión con la compu.');
}

async function open() {
  close();
  const key = readKey();
  if (!key || !wanted) return;
  set({ status: 'connecting' });
  const ch = await createChannel(key);
  if (!wanted || ws || key !== readKey()) return;
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/remote/phone/${ch.id}`);
  socket.binaryType = 'arraybuffer';
  ws = socket;
  channel = ch;
  let opened = false;
  let inbox: Promise<unknown> = Promise.resolve();
  let hail = 0;

  // Si la compu no contesta el saludo, se repite: pudo estar arrancando.
  const greet = async () => {
    window.clearTimeout(hail);
    const hello = await ch.hello();
    if (ws !== socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(hello);
    hail = window.setTimeout(greet, 4000);
  };

  socket.onopen = () => {
    opened = true;
    wait = 1000;
  };
  socket.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
    inbox = inbox.then(async () => {
      if (ws !== socket) return;
      if (typeof e.data === 'string') {
        if ((JSON.parse(e.data) as { pc?: boolean }).pc) return greet();
        window.clearTimeout(hail);
        dropAll('La compu se desconectó.');
        return set({ status: 'away' });
      }
      const m = new Uint8Array(e.data);
      if (m[0] === 2) {
        if (!(await ch.accept(m))) return;
        window.clearTimeout(hail);
        set({ status: 'on', error: '' });
        return;
      }
      const got = await ch.open(m);
      if (!got) return;
      const { t, id, ok, data, error } = got.msg;
      if (t === 'state') return set({ pc: got.msg as unknown as PcState, at: Date.now() });
      const w = waiting.get(id as number);
      if (!w) return;
      waiting.delete(id as number);
      window.clearTimeout(w.timer);
      if (ok) w.ok({ data, extra: got.extra });
      else w.fail(new Error(String(error)));
    }).catch(() => {});
  };
  socket.onclose = (e) => {
    window.clearTimeout(hail);
    if (ws !== socket) return;
    ws = null;
    dropAll('Se perdió la conexión con la compu.');
    if (e.code === 4001) return set({ status: 'taken' });
    set({ status: 'connecting' });
    // Un rechazo no trae motivo: se pregunta si fue la sesión.
    if (!opened) {
      void api('/api/config')
        .then(() => set({ error: '' }))
        .catch((err: unknown) => set({ error: err instanceof ApiError && err.code === 'login' ? 'Tu sesión terminó: cierra la app y vuelve a entrar.' : 'Sin conexión.' }));
    }
    retry = window.setTimeout(() => void open(), wait);
    wait = Math.min(wait * 2, 15_000);
  };
}

function push(msg: object) {
  const [socket, ch] = [ws, channel];
  if (state.status !== 'on' || !socket || !ch) return Promise.reject(new Error('La compu no está conectada.'));
  // En fila: la compu descarta lo que llega fuera de orden.
  const job = outbox.then(async () => {
    const data = await ch.seal(msg);
    if (socket.readyState !== WebSocket.OPEN) throw new Error('Se perdió la conexión con la compu.');
    socket.send(data);
  });
  outbox = job.catch(() => {});
  return job;
}

/** Orden sin respuesta, para lo que se manda muchas veces seguidas (mover el mouse, el volumen). */
export const send = (t: string, args: object = {}) => void push({ t, ...args }).catch(() => {});

/** Orden con respuesta. Falla con un mensaje para mostrar. */
export function ask<T = unknown>(t: string, args: object = {}, ms = 15_000): Promise<{ data: T; extra: Uint8Array<ArrayBuffer> }> {
  return new Promise((ok, fail) => {
    const id = ++ids;
    const timer = window.setTimeout(() => {
      waiting.delete(id);
      fail(new Error('La compu no respondió.'));
    }, ms);
    waiting.set(id, { ok: ok as (a: Answer) => void, fail, timer });
    push({ t, id, ...args }).catch((e: Error) => {
      window.clearTimeout(timer);
      waiting.delete(id);
      fail(e);
    });
  });
}

/** Cambio que se ve de inmediato, sin esperar a que la compu lo confirme. */
export const patchPc = (patch: Partial<PcState>) => state.pc && set({ pc: { ...state.pc, ...patch }, at: Date.now() });

export function pair(key: string) {
  localStorage.setItem(KEY, cleanKey(key));
  set({ paired: true, pc: null, error: '' });
  void open();
}
export function unpair() {
  localStorage.removeItem(KEY);
  close();
  set({ paired: false, pc: null, error: '', status: 'connecting' });
}
export const reconnect = () => void open();

/** Mantiene la conexión mientras la pantalla está montada y visible. */
export function useRemoteConnection() {
  useEffect(() => {
    const onVisible = () => {
      wanted = document.visibilityState === 'visible';
      if (!wanted) return close();
      if (!ws) void open();
    };
    onVisible();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      wanted = false;
      close();
      set({ status: 'connecting' });
    };
  }, []);
}
