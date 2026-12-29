/**
 * Protocolo con el programa Control PC (el mismo de src/Enlace.cs allá).
 * Todo va cifrado (AES-CBC) y firmado (HMAC-SHA256) con llaves derivadas de la clave
 * de vinculación; cada conexión mezcla números al azar de ambos lados y cada mensaje
 * va numerado, así que nada grabado antes se puede repetir.
 */
type Bytes = Uint8Array<ArrayBuffer>;

const utf8 = new TextEncoder();
const text = new TextDecoder();
const HOLA = utf8.encode('hola') as Bytes;

/** Deja solo las letras y números que usa la clave. Son 16. */
export const cleanKey = (key: string) => key.toUpperCase().replace(/[^A-Z2-7]/g, '');
export const isKey = (key: string) => cleanKey(key).length === 16;
export const prettyKey = (key: string) => (cleanKey(key).slice(0, 16).match(/.{1,4}/g) ?? []).join('-');

/** Clave dentro de lo que trae el QR (un enlace con #control=…) o null si es otra cosa. */
export const keyFrom = (text: string) => /#control=([A-Z2-7]{16})$/i.exec(text.trim())?.[1].toUpperCase() ?? null;

export function join(...parts: Uint8Array[]): Bytes {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

const hmacKey = (raw: Bytes) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const sign = async (key: CryptoKey, ...parts: Uint8Array[]): Promise<Bytes> => new Uint8Array(await crypto.subtle.sign('HMAC', key, join(...parts)));
const verify = (key: CryptoKey, mac: Bytes, ...parts: Uint8Array[]) => crypto.subtle.verify('HMAC', key, mac, join(...parts));

const number = (n: number): Bytes => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(n));
  return b;
};

export interface Channel {
  id: string;
  /** Saludo que abre una sesión nueva. */
  hello(): Promise<Bytes>;
  /** Respuesta de la compu al saludo: true si es de verdad y la sesión quedó abierta. */
  accept(msg: Bytes): Promise<boolean>;
  seal(msg: unknown): Promise<Bytes>;
  /** null si no es auténtico, es de otra sesión o ya se había recibido. */
  open(msg: Bytes): Promise<{ msg: Record<string, unknown>; extra: Bytes } | null>;
}

export async function createChannel(key: string): Promise<Channel> {
  const master = await hmacKey(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(cleanKey(key)))));
  const derive = (label: string) => sign(master, utf8.encode(label));
  const aes = async (label: string, use: 'encrypt' | 'decrypt') => crypto.subtle.importKey('raw', await derive(label), 'AES-CBC', false, [use]);
  const [canal, encOut, macOut, encIn, macIn] = await Promise.all([
    derive('canal'),
    aes('tel cifra', 'encrypt'),
    derive('tel firma').then(hmacKey),
    aes('pc cifra', 'decrypt'),
    derive('pc firma').then(hmacKey),
  ]);

  let mine: Bytes | null = null; // saludo que espera respuesta
  let nonces: Bytes | null = null;
  let sent = 0;
  let received = 0;

  return {
    id: [...canal.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    async hello() {
      nonces = null;
      mine = crypto.getRandomValues(new Uint8Array(16));
      return join(Uint8Array.of(1), mine, await sign(macOut, HOLA, mine));
    },
    async accept(m) {
      if (!mine || m.length !== 49 || m[0] !== 2) return false;
      const pc = m.slice(1, 17);
      if (!(await verify(macIn, m.slice(17), HOLA, mine, pc))) return false;
      nonces = join(mine, pc);
      mine = null;
      sent = received = 0;
      return true;
    },
    async seal(msg) {
      if (!nonces) throw new Error('Sin conexión con la compu.');
      const session = nonces;
      const n = number(++sent);
      const iv = crypto.getRandomValues(new Uint8Array(16));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, encOut, utf8.encode(JSON.stringify(msg))));
      return join(Uint8Array.of(3), n, iv, ct, await sign(macOut, session, n, iv, ct));
    },
    async open(m) {
      if (!nonces || m.length < 73 || m[0] !== 3) return null;
      const [n, iv, ct, mac] = [m.slice(1, 9), m.slice(9, 25), m.slice(25, -32), m.slice(-32)];
      if (!(await verify(macIn, mac, nonces, n, iv, ct))) return null;
      const num = Number(new DataView(n.buffer).getBigUint64(0));
      if (num <= received) return null;
      received = num;
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, encIn, ct));
      const len = new DataView(plain.buffer).getUint32(0);
      return { msg: JSON.parse(text.decode(plain.subarray(4, 4 + len))) as Record<string, unknown>, extra: plain.slice(4 + len) };
    },
  };
}

// ---- Lo que cuenta la compu ----
export interface AppVolume {
  app: string;
  name: string;
  vol: number;
  mute: boolean;
}
export interface PcWindow {
  h: number;
  title: string;
  app: string;
  name: string;
  min: boolean;
  front: boolean;
}
export interface Media {
  title: string;
  artist: string;
  app: string;
  playing: boolean;
  dur: number;
  next: boolean;
  prev: boolean;
  seek: boolean;
}
export interface PcState {
  pc: string;
  audio: boolean;
  vol: number;
  mute: boolean;
  apps: AppVolume[];
  media: Media | null;
  pos: number;
  windows: PcWindow[];
}
export interface InstalledApp {
  id: string;
  name: string;
}

// ---- Irme a dormir ----
export interface NightPlan {
  /** Hora local de la próxima alarma, sin zona. */
  alarm: string | null;
  habitguard: boolean;
  plugged: boolean;
  battery: number;
  apps: { app: string; name: string; n: number; mb: number; win: boolean; keep: boolean }[];
}

/** "hoy a las 5:00" o "mañana a las 6:30"; null si no hay alarma en las próximas 24 horas. */
export function alarmLabel(alarm: string | null, now = new Date()): string | null {
  if (!alarm) return null;
  const at = new Date(alarm);
  const left = at.getTime() - now.getTime();
  if (left < 0 || left > 86_400_000) return null;
  const h = at.getHours();
  return `${at.getDate() === now.getDate() ? 'hoy' : 'mañana'} a la${h % 12 === 1 ? '' : 's'} ${h % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}
export const listNames = (names: string[]) => new Intl.ListFormat('es').format(names);

/** Busca sin importar tildes ni mayúsculas. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const search = <T extends { name: string; title?: string }>(list: T[], q: string) => {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return list.filter((x) => words.every((w) => plain(`${x.name} ${x.title ?? ''}`).includes(w)));
};
