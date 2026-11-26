import { describe, expect, it } from 'vitest';
import {
  adjustCountdown,
  crossedThreshold,
  formatClock,
  formatElapsed,
  isFinished,
  pauseCountdown,
  progress,
  remainingMs,
  resumeCountdown,
  startCountdown,
} from '../src/lib/timer';

const T0 = 1_700_000_000_000;

describe('cuenta regresiva basada en timestamps', () => {
  it('calcula el restante a partir de Date.now(), no de ticks', () => {
    const c = startCountdown(90_000, T0);
    expect(remainingMs(c, T0)).toBe(90_000);
    expect(remainingMs(c, T0 + 30_000)).toBe(60_000);
  });

  it('sigue siendo exacta si la pantalla estuvo apagada (salto grande de tiempo)', () => {
    const c = startCountdown(120_000, T0);
    // No hubo ningún render durante 2 minutos y 5 segundos
    expect(remainingMs(c, T0 + 125_000)).toBe(0);
    expect(isFinished(c, T0 + 125_000)).toBe(true);
    expect(isFinished(c, T0 + 119_999)).toBe(false);
  });

  it('nunca muestra más que la duración aunque el reloj de pantalla vaya atrasado', () => {
    const c = startCountdown(30_000, T0);
    expect(remainingMs(c, T0 - 150)).toBe(30_000);
    expect(formatClock(remainingMs(c, T0 - 150))).toBe('0:30');
  });

  it('nunca devuelve tiempo negativo', () => {
    const c = startCountdown(10_000, T0);
    expect(remainingMs(c, T0 + 999_999)).toBe(0);
  });

  it('+15 s y −15 s ajustan el final', () => {
    let c = startCountdown(60_000, T0);
    c = adjustCountdown(c, 15_000, T0 + 10_000);
    expect(remainingMs(c, T0 + 10_000)).toBe(65_000);
    c = adjustCountdown(c, -15_000, T0 + 10_000);
    expect(remainingMs(c, T0 + 10_000)).toBe(50_000);
  });

  it('−15 s no baja de cero', () => {
    const c = adjustCountdown(startCountdown(10_000, T0), -15_000, T0);
    expect(remainingMs(c, T0)).toBe(0);
    expect(isFinished(c, T0)).toBe(true);
  });

  it('pausa y reanuda conservando el restante', () => {
    let c = startCountdown(60_000, T0);
    c = pauseCountdown(c, T0 + 20_000);
    expect(remainingMs(c, T0 + 500_000)).toBe(40_000); // en pausa no avanza
    c = resumeCountdown(c, T0 + 500_000);
    expect(remainingMs(c, T0 + 510_000)).toBe(30_000);
  });

  it('ajustar mientras está en pausa modifica el restante guardado', () => {
    let c = pauseCountdown(startCountdown(60_000, T0), T0);
    c = adjustCountdown(c, 15_000, T0 + 99_000);
    expect(remainingMs(c, T0 + 99_000)).toBe(75_000);
  });

  it('progreso va de 0 a 1', () => {
    const c = startCountdown(100_000, T0);
    expect(progress(c, T0)).toBe(0);
    expect(progress(c, T0 + 50_000)).toBeCloseTo(0.5);
    expect(progress(c, T0 + 200_000)).toBe(1);
  });
});

describe('aviso de 10 segundos', () => {
  it('se detecta una sola vez al cruzar el umbral', () => {
    expect(crossedThreshold(10_400, 9_900, 10_000)).toBe(true);
    expect(crossedThreshold(9_900, 9_700, 10_000)).toBe(false);
    expect(crossedThreshold(12_000, 11_000, 10_000)).toBe(false);
  });

  it('se detecta aunque se salte el umbral por pantalla apagada', () => {
    expect(crossedThreshold(30_000, 4_000, 10_000)).toBe(true);
  });
});

describe('formato', () => {
  it('formatClock redondea hacia arriba', () => {
    expect(formatClock(90_000)).toBe('1:30');
    expect(formatClock(59_001)).toBe('1:00');
    expect(formatClock(400)).toBe('0:01');
    expect(formatClock(0)).toBe('0:00');
  });

  it('formatElapsed incluye horas cuando hace falta', () => {
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
  });
});
