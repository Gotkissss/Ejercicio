import { describe, expect, it } from 'vitest';
import { addDays, applyPending, countDay, countIn, isoWeek, mondayOf, pendingKey, splitKey, weekLabel, weekOf, type Habit } from '../src/lib/habits';

const habit = (id: string): Habit => ({ id, name: id, emoji: '', detail: '', goal: 7 });

describe('semanas', () => {
  it('empieza en lunes y cruza de año', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(weekOf('2026-12-28').at(-1)).toBe('2027-01-03');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
  it('numera como el calendario ISO', () => {
    expect(isoWeek('2026-12-26')).toBe(52);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2027-01-04')).toBe(1);
  });
  it('nombra la semana', () => {
    expect(weekLabel('2026-12-21')).toBe('21 – 27 dic');
    expect(weekLabel('2026-12-28')).toBe('28 dic – 3 ene');
  });
});

describe('cambios pendientes', () => {
  it('se ven encima de lo que dice Notion', () => {
    const days = { '2026-12-26': ['a', 'b'] };
    const seen = applyPending(days, { [pendingKey('2026-12-26', 'a')]: false, [pendingKey('2026-12-25', 'c')]: true });
    expect(seen).toEqual({ '2026-12-26': ['b'], '2026-12-25': ['c'] });
    expect(days['2026-12-26']).toEqual(['a', 'b']);
  });
  it('soporta ids de Notion con signos', () => {
    expect(splitKey(pendingKey('2026-12-26', 'sn%7C|d'))).toEqual({ date: '2026-12-26', id: 'sn%7C|d' });
  });
  it('no cuenta hábitos que ya se borraron', () => {
    const days = { '2026-12-26': ['a', 'viejo'] };
    expect(countDay(days, '2026-12-26', [habit('a'), habit('b')])).toBe(1);
    expect(countIn(days, ['2026-12-25', '2026-12-26'], 'a')).toBe(1);
  });
});
