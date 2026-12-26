import { describe, expect, it } from 'vitest';
import { GYM_SESSIONS } from '../src/data/routine';
import { isAdaptationWeek, isDeloadWeek, suggest, timedTargetSec, weekNumber } from '../src/lib/progression';
import type { SetLog, WorkoutLog } from '../src/lib/types';

const goblet = GYM_SESSIONS['legs-a'].exercises[0]; // pierna, 4 × 8–12, calentamiento 50/75 %
const bench = GYM_SESSIONS['chest-shoulders'].exercises[0]; // tren superior, 4 × 8–12
const plank = GYM_SESSIONS['legs-a'].exercises[4];
const legRaise = GYM_SESSIONS['legs-b'].exercises[3];

function workout(exerciseId: string, sets: Partial<SetLog>[], opts: Partial<WorkoutLog> = {}): WorkoutLog {
  return {
    id: Math.random().toString(),
    type: 'gym',
    sessionId: 'x',
    date: '2026-01-01',
    startedAt: 1000,
    endedAt: 2000,
    deload: false,
    superset: false,
    sets: sets.map((s, i) => ({ exerciseId, setIndex: i, isWarmup: false, weightKg: 20, reps: 12, completedAt: 0, ...s })),
    ...opts,
  };
}

describe('doble progresión', () => {
  it('primera vez: sin peso sugerido', () => {
    const s = suggest(goblet, [], 'kg');
    expect(s.kind).toBe('first');
    expect(s.weightKg).toBeNull();
  });

  it('todas las series en el tope → sube peso (pierna: +2.5–5 kg)', () => {
    const w = workout(goblet.id, [{}, {}, {}, {}]);
    const s = suggest(goblet, [w], 'kg');
    expect(s.kind).toBe('increase');
    expect(s.weightKg).toBe(22.5);
    expect(s.weightMaxKg).toBe(25);
  });

  it('tren superior sube +1–2.5 kg', () => {
    const w = workout(bench.id, [{}, {}, {}, {}]);
    const s = suggest(bench, [w], 'kg');
    expect(s.kind).toBe('increase');
    expect(s.weightKg).toBe(21);
    expect(s.weightMaxKg).toBe(22.5);
  });

  it('una serie por debajo del tope → mismo peso, más reps', () => {
    const w = workout(goblet.id, [{}, {}, {}, { reps: 10 }]);
    const s = suggest(goblet, [w], 'kg');
    expect(s.kind).toBe('same');
    expect(s.weightKg).toBe(20);
  });

  it('si faltaron series de trabajo no sube', () => {
    const w = workout(goblet.id, [{}, {}, {}]); // 3 de 4
    expect(suggest(goblet, [w], 'kg').kind).toBe('same');
  });

  it('usa las series del día en que se hizo (elevaciones: 4 el martes, 3 el miércoles)', () => {
    const tuesday = GYM_SESSIONS['chest-shoulders'].exercises.find((e) => e.id === 'dumbbell-lateral-raise')!;
    const top = { weightKg: 8, reps: 20 };
    expect(suggest(tuesday, [workout(tuesday.id, [top, top, top], { sessionId: 'arms' })], 'kg').kind).toBe('increase');
    expect(suggest(tuesday, [workout(tuesday.id, [top, top, top], { sessionId: 'chest-shoulders' })], 'kg').kind).toBe('same');
  });

  it('las series de calentamiento no cuentan', () => {
    const w = workout(goblet.id, [
      { isWarmup: true, setIndex: 0, reps: 5, weightKg: 15 },
      { isWarmup: true, setIndex: 1, reps: 3, weightKg: 18 },
      { setIndex: 0 },
      { setIndex: 1 },
      { setIndex: 2 },
      { setIndex: 3 },
    ]);
    const s = suggest(goblet, [w], 'kg');
    expect(s.kind).toBe('increase');
    expect(s.lastWeightKg).toBe(20);
  });

  it('usa la sesión MÁS RECIENTE', () => {
    const old = workout(goblet.id, [{}, {}, {}, {}], { startedAt: 1 });
    const recent = workout(goblet.id, [{ weightKg: 25, reps: 9 }, { weightKg: 25, reps: 8 }, { weightKg: 25 }, { weightKg: 25 }], { startedAt: 5 });
    const s = suggest(goblet, [recent, old], 'kg');
    expect(s.kind).toBe('same');
    expect(s.weightKg).toBe(25);
  });

  it('en semana de descarga basta con completar la mitad de series', () => {
    const w = workout(goblet.id, [{}, {}], { deload: true });
    expect(suggest(goblet, [w], 'kg').kind).toBe('increase');
  });

  it('el mensaje usa la unidad elegida (lb)', () => {
    const w = workout(bench.id, [{}, {}, {}, {}]);
    expect(suggest(bench, [w], 'lb').message).toContain('lb');
  });

  it('ejercicio sin peso: progresa por reps', () => {
    const w = workout(legRaise.id, [{ weightKg: null, reps: 15 }, { weightKg: null, reps: 15 }, { weightKg: null, reps: 15 }]);
    expect(suggest(legRaise, [w], 'kg').kind).toBe('bodyweight-up');
  });
});

describe('plancha por tiempo', () => {
  it('empieza en 30 s y sube 5 s por semana hasta 60 s', () => {
    expect(timedTargetSec(plank, 1)).toBe(30);
    expect(timedTargetSec(plank, 2)).toBe(35);
    expect(timedTargetSec(plank, 7)).toBe(60);
    expect(timedTargetSec(plank, 20)).toBe(60);
    expect(suggest(plank, [], 'kg', 3).targetSec).toBe(40);
  });
});

describe('semanas del programa', () => {
  it('calcula la semana desde la fecha de inicio', () => {
    expect(weekNumber('2026-01-05', '2026-01-05')).toBe(1);
    expect(weekNumber('2026-01-05', '2026-01-11')).toBe(1);
    expect(weekNumber('2026-01-05', '2026-01-12')).toBe(2);
    expect(weekNumber('2026-01-05', '2026-03-02')).toBe(9);
    expect(weekNumber('2026-01-05', '2025-12-01')).toBe(1);
  });

  it('semanas 1–2 son de adaptación', () => {
    expect(isAdaptationWeek(1)).toBe(true);
    expect(isAdaptationWeek(2)).toBe(true);
    expect(isAdaptationWeek(3)).toBe(false);
  });

  it('descarga después de cada 8 semanas de entrenamiento', () => {
    expect(isDeloadWeek(8)).toBe(false);
    expect(isDeloadWeek(9)).toBe(true);
    expect(isDeloadWeek(18)).toBe(true);
    expect(isDeloadWeek(10)).toBe(false);
  });
});
