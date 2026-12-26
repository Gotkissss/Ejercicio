import { describe, expect, it } from 'vitest';
import { dayLabel, formatWorked, groupTasks, unseen, workedToday, type WorkTask } from '../src/lib/tekras';
// @ts-expect-error módulo JS del servidor, sin tipos
import { forPhone } from '../server/tekras.js';

const task = (id: string, date: string, extra: Partial<WorkTask> = {}): WorkTask => ({ id, title: id, date, done: false, tags: [], boss: null, ...extra });
const boss = { at: '2026-12-26T10:00:00.000Z', note: '' };

describe('tareas', () => {
  it('separa atrasadas, hoy y próximas, con las de tu jefe primero', () => {
    const g = groupTasks(
      [task('ayer', '2026-12-25'), task('hoy', '2026-12-26'), task('jefe', '2026-12-26', { boss }), task('hecha', '2026-12-26', { done: true }), task('lunes', '2026-12-28'), task('mañana', '2026-12-27'), task('vieja', '2026-12-20', { done: true })],
      '2026-12-26',
    );
    expect(g.late.map((t) => t.id)).toEqual(['ayer']);
    expect(g.today.map((t) => t.id)).toEqual(['jefe', 'hoy', 'hecha']);
    expect(g.later.map((d) => [d.date, d.items.length])).toEqual([['2026-12-27', 1], ['2026-12-28', 1]]);
  });
  it('solo son nuevas las de tu jefe, pendientes y posteriores a tu última visita', () => {
    const tasks = [task('a', '2026-12-26', { boss }), task('b', '2026-12-26'), task('c', '2026-12-26', { boss, done: true })];
    expect(unseen(tasks, '2026-12-26T09:00:00.000Z').map((t) => t.id)).toEqual(['a']);
    expect(unseen(tasks, '2026-12-26T11:00:00.000Z')).toEqual([]);
  });
  it('nombra los días', () => {
    expect([dayLabel('2027-01-01', '2026-12-31'), dayLabel('2026-12-30', '2026-12-31'), dayLabel('2026-12-28', '2026-12-26')]).toEqual(['Mañana', 'Ayer', 'Lunes, 28 dic']);
  });
});

describe('jornada', () => {
  const at = (h: number, m = 0, d = 26) => new Date(2026, 11, d, h, m);
  it('suma los tramos de hoy y el que sigue abierto, sin contar otros días ni salidas olvidadas', () => {
    const sessions = [
      { start: at(8, 0, 25).toISOString(), end: at(12, 0, 25).toISOString(), unclosed: false },
      { start: at(6).toISOString(), end: null, unclosed: true },
      { start: at(8).toISOString(), end: at(10, 30).toISOString(), unclosed: false },
      { start: at(11).toISOString(), end: null, unclosed: false },
    ];
    const ms = workedToday({ online: true, since: null, sessions }, at(12, 5).getTime());
    expect(formatWorked(ms)).toBe('3 h 35');
    expect(formatWorked(59_000)).toBe('0 min');
  });
});

describe('lo que se manda al teléfono', () => {
  it('deja fuera lo completado hace tiempo y lo muy lejano, y une la nota de tu jefe', () => {
    const raw = (id: string, date: string, done = false, lastEdited = '2026-01-01T00:00:00Z') => ({ id, title: id, date, done, tags: ['ZTNA'], lastEdited });
    const out = forPhone({
      today: '2026-12-26',
      tagColors: { ZTNA: 'purple' },
      assigned: [{ id: 'jefe', at: 'x', note: 'nota' }],
      shift: {},
      pushKey: 'k',
      tasks: [raw('vieja', '2026-11-01'), raw('hecha vieja', '2026-11-01', true), raw('recuperada', '2026-12-20', true, new Date().toISOString()), raw('jefe', '2026-12-26'), raw('lejana', '2027-06-01')],
    });
    expect(out.tasks.map((t: WorkTask) => t.id)).toEqual(['vieja', 'recuperada', 'jefe']);
    expect(out.tasks[2]).toMatchObject({ boss: { note: 'nota' }, tags: [{ name: 'ZTNA', color: 'purple' }] });
  });
});
