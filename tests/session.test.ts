import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS del servidor, sin tipos
import { createSession } from '../server/session.js';

const DAY = 86_400_000;
const make = (password = 'clave larga', start = Date.UTC(2026, 11, 26)) => {
  const clock = { t: start };
  return { clock, s: createSession({ user: 'diego', password, now: () => clock.t }) };
};
const value = (setCookie: string) => setCookie.split(';')[0];

describe('sesión', () => {
  it('dura más de un año y pide renovarse a la semana', () => {
    const { clock, s } = make();
    const cookie = value(s.cookie(true));
    expect(s.stale(s.read(cookie))).toBe(false);
    clock.t += 8 * DAY;
    expect(s.stale(s.read(`otra=1; ${cookie}`))).toBe(true);
    clock.t += 380 * DAY;
    expect(s.read(cookie)).not.toBeNull();
    clock.t += 20 * DAY;
    expect(s.read(cookie)).toBeNull();
  });
  it('rechaza cookies alteradas, vacías o del futuro', () => {
    const { clock, s } = make();
    const cookie = value(s.cookie(true));
    const [issued, mac] = cookie.split('=')[1].split('.');
    for (const bad of ['', 'mi_rutina=', 'mi_rutina=abc.def', `mi_rutina=${Number(issued) + 1}.${mac}`, `mi_rutina=${issued}.`, `mi_rutina=${issued}`]) expect(s.read(bad)).toBeNull();
    clock.t -= DAY;
    expect(s.read(cookie)).toBeNull();
  });
  it('cambiar la contraseña cierra las sesiones', () => {
    expect(make('nueva').s.read(value(make().s.cookie(true)))).toBeNull();
  });
  it('la cookie es solo para el servidor y por conexión segura', () => {
    expect(make().s.cookie(true)).toMatch(/HttpOnly; SameSite=Lax; Secure$/);
  });
});

describe('entrada', () => {
  it('acepta solo los datos correctos y tolera un espacio que agregue el teclado', () => {
    const { s } = make();
    expect(s.login('a', 'diego ', 'clave larga')).toBe(true);
    for (const [u, p] of [['diego', 'x'], ['x', 'clave larga'], ['', ''], [undefined, undefined]]) expect(s.login('a', u, p)).toBe(false);
  });
  it('frena los intentos repetidos por IP y luego deja volver a probar', () => {
    const { clock, s } = make();
    for (let i = 0; i < 10; i++) s.login('a', 'diego', 'x');
    expect([s.blocked('a'), s.blocked('b')]).toEqual([true, false]);
    clock.t += 16 * 60_000;
    expect(s.blocked('a')).toBe(false);
  });
});
