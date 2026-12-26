import { describe, expect, it } from 'vitest';
import { SWIM_SESSIONS } from '../src/data/routine';
import { advanceSwim, applyBelt, expandSwim, gotoSwimStep, startSwim, swimRemainingTotalMs, toggleSwimPause, totalSwimSec } from '../src/lib/swim';
import { remainingMs } from '../src/lib/timer';

const T0 = 1_700_000_000_000;

describe('expansión de sesiones de natación', () => {
  it('cada sesión dura ~90 min', () => {
    for (const s of Object.values(SWIM_SESSIONS)) {
      const min = totalSwimSec(expandSwim(s)) / 60;
      expect(min).toBeGreaterThanOrEqual(88);
      expect(min).toBeLessThanOrEqual(91);
    }
  });

  it('miércoles: 3 rondas de 8 × (30 s fuerte + 30 s suave) se expanden con 3 min entre rondas', () => {
    const steps = expandSwim(SWIM_SESSIONS.intervals).filter((s) => s.blockId === 'main');
    expect(steps).toHaveLength(3 * 8 * 2 + 2);
    expect(steps[0]).toMatchObject({ name: '¡Fuerte!', durationSec: 30, counter: 'Ronda 1/3 · Rep 1/8' });
    expect(steps[1]).toMatchObject({ name: 'Suave', durationSec: 30 });
    expect(steps[16]).toMatchObject({ durationSec: 180 });
    expect(totalSwimSec(steps)).toBe(30 * 60);
  });

  it('martes: 3 × 12 min con 2 min de pecho entre bloques (sin descanso al final)', () => {
    const steps = expandSwim(SWIM_SESSIONS.endurance).filter((s) => s.blockId === 'main');
    expect(steps.map((s) => s.durationSec)).toEqual([720, 120, 720, 120, 720]);
  });

  it('viernes: pirámide 2-4-6-8-6-4-2 con 1 min de descanso = 38 min', () => {
    const steps = expandSwim(SWIM_SESSIONS['technique-pyramid']).filter((s) => s.blockId === 'pyramid');
    expect(totalSwimSec(steps)).toBe(38 * 60);
    expect(steps.filter((s) => s.intensity !== 'descanso').map((s) => s.durationSec / 60)).toEqual([2, 4, 6, 8, 6, 4, 2]);
  });

  it('los bloques de técnica tienen videos de YouTube', () => {
    const queries = Object.values(SWIM_SESSIONS).flatMap((s) => s.blocks.flatMap((b) => b.videos ?? []).map((v) => v.query));
    expect(queries).toEqual(
      expect.arrayContaining(['respiración bilateral crol', 'catch up drill natación', 'patada de delfín principiantes', 'mariposa a un brazo ejercicio']),
    );
  });
});

describe('cinturón de nado estático', () => {
  it('cambia "en óvalo" por "atado al cinturón"', () => {
    expect(applyBelt('Libre en óvalo a ritmo moderado.', true)).toBe('Libre atado al cinturón a ritmo moderado.');
    expect(applyBelt('Libre en óvalo a ritmo moderado.', false)).toBe('Libre en óvalo a ritmo moderado.');
  });
});

describe('reproductor de intervalos', () => {
  const steps = expandSwim(SWIM_SESSIONS.intervals);

  it('no cambia antes de tiempo', () => {
    const p = startSwim(steps, T0);
    const { player, changes } = advanceSwim(steps, p, T0 + 599_000);
    expect(changes).toBe(0);
    expect(player.index).toBe(0);
  });

  it('avanza al terminar el tramo', () => {
    const p = startSwim(steps, T0);
    const { player, changes } = advanceSwim(steps, p, T0 + 600_000);
    expect(changes).toBe(1);
    expect(player.index).toBe(1);
  });

  it('se pone al día si la pantalla estuvo apagada varios tramos, sin desfasarse', () => {
    // Saltamos al inicio del bloque principal (intervalos de 30 s)
    const mainStart = steps.findIndex((s) => s.blockId === 'main');
    const p = gotoSwimStep(steps, startSwim(steps, T0), mainStart, T0);
    // 95 s después: pasaron 3 tramos de 30 s completos y 5 s del cuarto
    const { player, changes } = advanceSwim(steps, p, T0 + 95_000);
    expect(changes).toBe(3);
    expect(player.index).toBe(mainStart + 3);
    expect(remainingMs(player.countdown, T0 + 95_000)).toBe(25_000);
  });

  it('termina al final de la sesión', () => {
    const p = startSwim(steps, T0);
    const { player } = advanceSwim(steps, p, T0 + 200 * 60_000);
    expect(player.finished).toBe(true);
    expect(swimRemainingTotalMs(steps, player, T0 + 200 * 60_000)).toBe(0);
  });

  it('en pausa no avanza', () => {
    const p = toggleSwimPause(startSwim(steps, T0), T0 + 1000);
    const { changes } = advanceSwim(steps, p, T0 + 10 * 60_000);
    expect(changes).toBe(0);
  });

  it('anterior/siguiente reinicia el tramo', () => {
    const p = gotoSwimStep(steps, startSwim(steps, T0), 1, T0 + 5_000);
    expect(p.index).toBe(1);
    expect(remainingMs(p.countdown, T0 + 5_000)).toBe(steps[1].durationSec * 1000);
    expect(gotoSwimStep(steps, p, -4, T0).index).toBe(0);
  });

  it('el tiempo total restante suma el tramo actual y los que faltan', () => {
    const p = startSwim(steps, T0);
    expect(swimRemainingTotalMs(steps, p, T0)).toBe(totalSwimSec(steps) * 1000);
  });
});
