import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { alarmLabel, cleanKey, createChannel, isKey, keyFrom, prettyKey, search } from '../src/lib/remote';
// @ts-expect-error módulo JS del servidor, sin tipos
import { attachRemote } from '../server/remote.js';

const KEY = 'ABCD-EFGH-2345-WXYZ';
const hmac = (key: Buffer, ...parts: (Buffer | string)[]) => parts.reduce((h, p) => h.update(p), createHmac('sha256', key)).digest();

/** La compu, hecha aparte con node:crypto siguiendo el mismo protocolo que Enlace.cs. */
function fakePc(key: string) {
  const master = createHash('sha256').update(cleanKey(key)).digest();
  const k = (s: string) => hmac(master, s);
  let nonces: Buffer;
  let sent = 0n;
  return {
    canal: k('canal').toString('hex').slice(0, 32),
    greet(m: Uint8Array) {
      const tel = Buffer.from(m.slice(1, 17));
      if (!hmac(k('tel firma'), 'hola', tel).equals(Buffer.from(m.slice(17)))) return null;
      const pc = randomBytes(16);
      nonces = Buffer.concat([tel, pc]);
      return new Uint8Array(Buffer.concat([Buffer.of(2), pc, hmac(k('pc firma'), 'hola', tel, pc)]));
    },
    seal(msg: object, extra = Buffer.alloc(0)) {
      const json = Buffer.from(JSON.stringify(msg));
      const len = Buffer.alloc(4);
      len.writeUInt32BE(json.length);
      const n = Buffer.alloc(8);
      n.writeBigUInt64BE(++sent);
      const iv = randomBytes(16);
      const c = createCipheriv('aes-256-cbc', k('pc cifra'), iv);
      const ct = Buffer.concat([c.update(Buffer.concat([len, json, extra])), c.final()]);
      return new Uint8Array(Buffer.concat([Buffer.of(3), n, iv, ct, hmac(k('pc firma'), nonces, n, iv, ct)]));
    },
    open(m: Uint8Array) {
      const b = Buffer.from(m);
      const [n, iv, ct, mac] = [b.subarray(1, 9), b.subarray(9, 25), b.subarray(25, -32), b.subarray(-32)];
      if (!hmac(k('tel firma'), nonces, n, iv, ct).equals(mac)) return null;
      const d = createDecipheriv('aes-256-cbc', k('tel cifra'), iv);
      return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString());
    },
  };
}

describe('clave', () => {
  it('se acepta con o sin guiones y en minúsculas', () => {
    expect(isKey('abcd efgh 2345 wxyz')).toBe(true);
    expect(isKey('ABCD-EFGH')).toBe(false);
    expect(prettyKey('abcdefgh2345wxyz')).toBe(KEY);
  });
});

describe('código QR', () => {
  it('saca la clave del enlace y rechaza cualquier otra cosa', () => {
    expect(keyFrom('https://mi.app/#control=ABCDEFGH2345WXYZ')).toBe('ABCDEFGH2345WXYZ');
    expect(keyFrom('https://mi.app/')).toBeNull();
    expect(keyFrom('https://mi.app/#control=ABCD')).toBeNull();
    expect(keyFrom('WIFI:S:casa;P:ABCDEFGH2345WXYZ;;')).toBeNull();
  });
});

describe('alarma', () => {
  const night = new Date(2026, 11, 28, 23, 30);
  it('dice cuándo suena', () => {
    expect(alarmLabel('2026-12-29T05:00:00', night)).toBe('mañana a las 5:00 a. m.');
    expect(alarmLabel('2026-12-29T01:05:00', new Date(2026, 11, 29, 0, 30))).toBe('hoy a la 1:05 a. m.');
  });
  it('no promete una alarma que no es de esta noche', () => {
    expect(alarmLabel('2026-12-31T05:00:00', night)).toBeNull();
    expect(alarmLabel('2026-12-28T05:00:00', night)).toBeNull();
    expect(alarmLabel(null, night)).toBeNull();
  });
});

describe('canal cifrado', () => {
  const pair = async (phoneKey = KEY, pcKey = KEY) => {
    const phone = await createChannel(phoneKey);
    const pc = fakePc(pcKey);
    const hi = pc.greet(await phone.hello());
    return { phone, pc, ok: hi ? await phone.accept(hi) : false };
  };

  it('se entienden en los dos sentidos, con imagen incluida', async () => {
    const { phone, pc, ok } = await pair();
    expect(ok).toBe(true);
    expect(phone.id).toBe(pc.canal);
    expect(pc.open(await phone.seal({ t: 'vol', v: 30 }))).toEqual({ t: 'vol', v: 30 });
    const got = await phone.open(pc.seal({ id: 1, ok: true, data: 'ñ' }, Buffer.from([9, 8, 7])));
    expect(got?.msg).toEqual({ id: 1, ok: true, data: 'ñ' });
    expect([...got!.extra]).toEqual([9, 8, 7]);
  });

  it('con otra clave no hay sesión', async () => {
    expect((await pair(KEY, 'ABCD-EFGH-2345-WXYA')).ok).toBe(false);
  });

  it('rechaza lo repetido, lo alterado y lo de otra sesión', async () => {
    const { phone, pc } = await pair();
    const m = pc.seal({ t: 'state' });
    expect(await phone.open(m)).not.toBeNull();
    expect(await phone.open(m)).toBeNull();
    const bad = pc.seal({ t: 'state' });
    bad[30] ^= 1;
    expect(await phone.open(bad)).toBeNull();
    const old = pc.seal({ t: 'state' });
    await phone.accept(pc.greet(await phone.hello())!);
    expect(await phone.open(old)).toBeNull();
  });

  it('una respuesta de saludo grabada no abre otra sesión', async () => {
    const phone = await createChannel(KEY);
    const pc = fakePc(KEY);
    const hi = pc.greet(await phone.hello())!;
    expect(await phone.accept(hi)).toBe(true);
    await phone.hello();
    expect(await phone.accept(hi)).toBe(false);
  });
});

describe('puente', () => {
  const CANAL = 'a'.repeat(32);
  let server: Server;
  let base: string;
  beforeEach(async () => {
    server = createServer();
    attachRemote(server, { allowed: (req: { headers: { cookie?: string } }) => req.headers.cookie === 'ok' });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  const connect = (path: string, headers: Record<string, string> = {}) => {
    const ws = new WebSocket(`ws://${base}/remote/${path}`, { headers });
    const inbox: string[] = [];
    let wake = () => {};
    ws.on('message', (d: Buffer, bin: boolean) => {
      inbox.push(bin ? `bin:${d}` : String(d));
      wake();
    });
    return {
      ws,
      opened: new Promise<number>((r) => {
        ws.on('open', () => r(101));
        ws.on('unexpected-response', (_q, res) => r(res.statusCode!));
        ws.on('error', () => {});
      }),
      closed: new Promise<number>((r) => ws.on('close', r)),
      next: async () => {
        while (!inbox.length) await new Promise<void>((r) => (wake = r));
        return inbox.shift();
      },
    };
  };
  const phone = (canal = CANAL, headers = {}) => connect(`phone/${canal}`, { cookie: 'ok', origin: `http://${base}`, ...headers });

  it('pasa mensajes entre la compu y el teléfono y avisa quién está', async () => {
    const pc = connect(`pc/${CANAL}`);
    expect(await pc.next()).toBe('{"phone":false}');
    const tel = phone();
    expect(await tel.next()).toBe('{"pc":true}');
    expect(await pc.next()).toBe('{"phone":true}');
    tel.ws.send(Buffer.from('hola'));
    expect(await pc.next()).toBe('bin:hola');
    pc.ws.send(Buffer.from('listo'));
    expect(await tel.next()).toBe('bin:listo');
    pc.ws.close();
    expect(await tel.next()).toBe('{"pc":false}');
  });

  it('el teléfono necesita sesión y venir de la propia app', async () => {
    expect(await phone(CANAL, { cookie: 'no' }).opened).toBe(401);
    expect(await phone(CANAL, { origin: 'https://otro.sitio' }).opened).toBe(401);
    expect(await connect(`phone/${CANAL}`, { cookie: 'ok' }).opened).toBe(401);
  });

  it('no mezcla canales ni acepta rutas raras', async () => {
    const pc = connect(`pc/${CANAL}`);
    await pc.next();
    const other = phone('b'.repeat(32));
    expect(await other.next()).toBe('{"pc":false}');
    expect(await connect('pc/corto').opened).toBe(404);
  });

  it('el teléfono más nuevo se queda con el control', async () => {
    const one = phone();
    await one.next();
    const two = phone();
    expect(await one.closed).toBe(4001);
    expect(await two.next()).toBe('{"pc":false}');
  });

  it('limita cuántas compus puede abrir una misma dirección', async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push(await connect(`pc/${String(i).repeat(32)}`).opened);
    expect(codes).toEqual([101, 101, 101, 101, 101, 503]);
  });
});

describe('búsqueda', () => {
  it('ignora tildes y mira también el título de la ventana', () => {
    const list = [{ name: 'Música' }, { name: 'Brave', title: 'YouTube - lofi' }];
    expect(search(list, 'musica')).toHaveLength(1);
    expect(search(list, 'brave lofi')).toHaveLength(1);
    expect(search(list, '')).toHaveLength(2);
  });
});
