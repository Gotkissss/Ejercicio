import { describe, expect, it } from 'vitest';
import { GYM_SESSIONS } from '../src/data/routine';
import { buildGymPlan, type SetStep } from '../src/lib/gymPlan';

const opts = { superset: false, deload: false, transition: true, week: 1 };
const sets = (steps: ReturnType<typeof buildGymPlan>) => steps.filter((s): s is SetStep => s.kind === 'set');

describe('plan de la sesión de gym', () => {
  it('empieza con caminadora (5 min) y movilidad (2 min)', () => {
    const plan = buildGymPlan(GYM_SESSIONS['legs-a'], opts);
    expect(plan[0]).toMatchObject({ kind: 'timer', key: 'treadmill', durationSec: 300 });
    expect(plan[1]).toMatchObject({ kind: 'timer', key: 'mobility', durationSec: 120 });
  });

  it('incluye las series de calentamiento marcadas, con 60 s de descanso', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS['legs-a'], opts));
    const goblet = s.filter((x) => x.exercise.id === 'dumbbell-goblet-squat');
    expect(goblet).toHaveLength(6); // 2 calentamiento + 4 trabajo
    expect(goblet[0]).toMatchObject({ isWarmup: true, warmupPercent: 50, restAfterSec: 60 });
    expect(goblet[1]).toMatchObject({ isWarmup: true, warmupPercent: 75, restAfterSec: 60 });
    expect(goblet[2]).toMatchObject({ isWarmup: false, restAfterSec: 120 });
  });

  it('la última serie de un ejercicio tiene transición de 2 min', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS['legs-a'], opts));
    const lastGoblet = s.filter((x) => x.exercise.id === 'dumbbell-goblet-squat').at(-1)!;
    expect(lastGoblet).toMatchObject({ restAfterSec: 120, restLabel: 'Transición' });
  });

  it('sin temporizador de transición, la última serie no tiene descanso', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS['legs-a'], { ...opts, transition: false }));
    const lastRdl = s.filter((x) => x.exercise.id === 'dumbbell-romanian-deadlift').at(-1)!;
    expect(lastRdl.restAfterSec).toBe(0);
  });

  it('la última serie de la sesión no tiene descanso', () => {
    const plan = buildGymPlan(GYM_SESSIONS['legs-a'], opts);
    expect((plan.at(-1) as SetStep).restAfterSec).toBe(0);
  });

  it('semana de descarga: la mitad de series de trabajo (redondeando hacia arriba)', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS['legs-a'], { ...opts, deload: true }));
    expect(s.filter((x) => x.exercise.id === 'dumbbell-goblet-squat' && !x.isWarmup)).toHaveLength(2);
    expect(s.filter((x) => x.exercise.id === 'dumbbell-romanian-deadlift')).toHaveLength(2); // 3 → 2
  });

  it('la plancha usa el objetivo de tiempo de la semana', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS['legs-a'], { ...opts, week: 3 }));
    const plank = s.find((x) => x.exercise.id === 'plank')!;
    expect(plank.targetSec).toBe(40);
    expect(plank.targetLabel).toBe('40 s');
  });

  it('modo superserie: alterna A/B, sin descanso tras A y 75 s tras B', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS.arms, { ...opts, superset: true }));
    const first6 = s.slice(0, 6).map((x) => x.exercise.id);
    expect(first6).toEqual([
      'cable-bicep-curl',
      'seated-dumbbell-overhead-tricep-extension',
      'cable-bicep-curl',
      'seated-dumbbell-overhead-tricep-extension',
      'cable-bicep-curl',
      'seated-dumbbell-overhead-tricep-extension',
    ]);
    expect(s[0].restAfterSec).toBe(0);
    expect(s[1].restAfterSec).toBe(75);
    expect(s[5]).toMatchObject({ restLabel: 'Transición', restAfterSec: 120 });
    expect(s[6].exercise.id).toBe('dumbbell-hammer-curl');
  });

  it('sin superserie, el miércoles sigue el orden normal', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS.arms, opts));
    expect(s.slice(0, 3).every((x) => x.exercise.id === 'cable-bicep-curl')).toBe(true);
    expect(s[0].restAfterSec).toBe(60);
  });

  it('ejercicios por lado indican "por lado"', () => {
    const s = sets(buildGymPlan(GYM_SESSIONS.back, opts));
    const row = s.find((x) => x.exercise.id === 'one-arm-dumbbell-row')!;
    expect(row.targetLabel).toBe('8–12 reps por lado');
    expect(row.restAfterSec).toBe(90);
  });
});
