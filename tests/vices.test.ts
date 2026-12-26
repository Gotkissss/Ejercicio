import { describe, expect, it } from 'vitest';
import { normalize } from '../src/lib/storage';
import { elapsed, isVice, nextGoal, restart, sayFor, spell, toInput, type Vice } from '../src/lib/vices';

const H = 3_600_000;
const D = 24 * H;
const vice = (extra: Partial<Vice> = {}): Vice => ({ id: 'a', name: 'Alcohol', since: 1000, best: 0, resets: 0, ...extra });

describe('contador de vicios', () => {
  it('dice el tiempo en la unidad que toca', () => {
    expect([sayFor(0), sayFor(60_000), sayFor(H), sayFor(5.5 * H), sayFor(D), sayFor(2 * D + 4 * H)]).toEqual(['0 minutos', '1 minuto', '1 hora', '5 horas', '1 día', '2 días']);
    expect(spell(2 * D + 4 * H)).toEqual({ value: 2, unit: 'días', rest: 'y 4 h' });
  });
  it('al reiniciar empieza de cero y guarda el récord', () => {
    const once = restart(vice(), 1000 + 5 * D);
    expect([elapsed(once, 1000 + 5 * D), once.best, once.resets]).toEqual([0, 5 * D, 1]);
    const twice = restart(once, 1000 + 7 * D);
    expect([twice.best, twice.resets]).toEqual([5 * D, 2]);
  });
  it('nunca cuenta negativo si el reloj cambia', () => {
    expect(elapsed(vice({ since: 5000 }), 1000)).toBe(0);
  });
  it('avanza de meta en meta, también después del año', () => {
    expect(nextGoal(0)).toEqual({ days: 1, progress: 0 });
    expect(nextGoal(2 * D)).toEqual({ days: 3, progress: 0.5 });
    expect(nextGoal(3 * D)).toEqual({ days: 7, progress: 0 });
    expect(nextGoal(365 * D)).toEqual({ days: 730, progress: 0 });
    expect(nextGoal(800 * D).days).toBe(1095);
  });
  it('la fecha del formulario va y vuelve sin moverse', () => {
    const ts = new Date(2026, 11, 26, 1, 5).getTime();
    expect(toInput(ts)).toBe('2026-12-26T01:05');
    expect(new Date(toInput(ts)).getTime()).toBe(ts);
  });
  it('se conserva en los datos guardados y no rompe los respaldos viejos', () => {
    expect(normalize({ version: 1, vices: [vice(), { id: 3 } as unknown as Vice] }).vices).toEqual([vice()]);
    expect(normalize({ version: 1 }).vices).toEqual([]);
    expect(isVice({ ...vice(), since: NaN })).toBe(false);
  });
});
