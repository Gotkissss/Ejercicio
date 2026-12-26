import { describe, expect, it } from 'vitest';
import { GYM_SESSIONS, SWIM_SESSIONS, WEEK, dayPlan } from '../src/data/routine';

describe('calendario semanal', () => {
  it('piscina martes, miércoles y viernes; nunca el lunes', () => {
    expect(WEEK.filter((d) => d.swim).map((d) => d.name)).toEqual(['Martes', 'Miércoles', 'Viernes']);
    expect(dayPlan(1).swim).toBeUndefined();
    expect(dayPlan(2)).toMatchObject({ gym: 'chest-shoulders', swim: 'endurance' });
  });

  it('todas las sesiones del calendario existen y ninguna se queda fuera', () => {
    expect(WEEK.flatMap((d) => d.gym ?? []).sort()).toEqual(Object.keys(GYM_SESSIONS).sort());
    expect(WEEK.flatMap((d) => d.swim ?? []).sort()).toEqual(Object.keys(SWIM_SESSIONS).sort());
  });
});
