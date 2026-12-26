import { beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS del servidor, sin tipos
import { createHabits, isDate, parseItem } from '../server/habits.js';
// @ts-expect-error módulo JS del servidor, sin tipos
import { createNotion } from '../server/notion.js';

const text = (s: string) => [{ plain_text: s }];
type Row = { id: string; date: string; marks: Record<string, boolean>; month?: string; trashed?: boolean };

/** Notion de mentira: una base de hábitos, sus meses y la lista de la página. */
function fakeNotion() {
  const state = {
    columns: { p1: 'Piano', d1: 'Dormir bien', e1: ' Ejercicio' } as Record<string, string>,
    rows: [] as Row[],
    limit: 0,
    calls: [] as string[],
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'retry-after': '1' } });
  const list = (results: unknown[]) => json({ results, has_more: false });
  const page = (r: Row) => ({
    id: r.id,
    properties: {
      Date: { type: 'date', date: { start: r.date } },
      ...Object.fromEntries(Object.entries(state.columns).map(([id, name]) => [name, { id, type: 'checkbox', checkbox: Boolean(r.marks[id]) }])),
    },
  });
  const apply = (r: Row, props: Record<string, { checkbox?: boolean }>) => {
    for (const [name, v] of Object.entries(props)) {
      const id = Object.keys(state.columns).find((k) => state.columns[k] === name);
      if (id && v.checkbox !== undefined) r.marks[id] = v.checkbox;
    }
  };
  const fetchImpl = async (url: string, init: { method: string; body?: string }) => {
    const path = url.replace('https://api.notion.com/v1', '').split('?')[0];
    const body = init.body ? JSON.parse(init.body) : null;
    state.calls.push(`${init.method} ${path}`);
    await new Promise((r) => setTimeout(r, 1));
    if (state.limit-- > 0) return json({}, 429);
    if (path === '/databases/db')
      return json({
        id: 'db',
        title: text('Habit Tracker'),
        parent: { type: 'page_id', page_id: 'inner' },
        properties: {
          ...Object.fromEntries(Object.entries(state.columns).map(([id, name]) => [name, { id, type: 'checkbox' }])),
          Checkbox: { id: 'x', type: 'checkbox' },
          Date: { id: 'f', type: 'date' },
          Month: { id: 'm', type: 'relation', relation: { database_id: 'months' } },
        },
      });
    if (path === '/databases/months/query') return list([{ id: 'ene27', properties: { Name: { type: 'title', title: text('January 2027 ') } } }]);
    if (path === '/databases/db/query') {
      const [from, to] = [body.filter.and[0].date.on_or_after, body.filter.and[1].date.on_or_before];
      return list(state.rows.filter((r) => !r.trashed && r.date >= from && r.date <= to).map(page));
    }
    if (path === '/blocks/inner/children') return list([]);
    if (path === '/pages/inner' && init.method === 'GET') return json({ parent: { type: 'block_id', block_id: 'box' } });
    if (path === '/blocks/box') return json({ parent: { type: 'page_id', page_id: 'top' } });
    if (path === '/blocks/top/children') return list([{ id: 'col', type: 'callout', has_children: true }]);
    if (path === '/blocks/col/children')
      return list(
        ['🌙 Dormir bien: dormir a las 10.', '🏋️ Ejercicio: entrenar 4-5 veces por semana.', '🎹 Piano: 45 minutos.', '⭐ Leave 5 black stars'].map((t) => ({
          id: t,
          type: 'bulleted_list_item',
          bulleted_list_item: { rich_text: text(t) },
        })),
      );
    if (path === '/pages' && init.method === 'POST') {
      const r: Row = { id: `r${state.rows.length + 1}`, date: body.properties.Date.date.start, marks: {}, month: body.properties.Month?.relation[0].id };
      apply(r, body.properties);
      state.rows.push(r);
      return json(page(r));
    }
    const row = state.rows.find((r) => path === `/pages/${r.id}`);
    if (row && row.trashed) return json({ message: "Can't edit block that is archived." }, 400);
    if (row) {
      if (Object.keys(body.properties).some((n) => !Object.values(state.columns).includes(n))) return json({ message: 'no es una propiedad' }, 400);
      apply(row, body.properties);
      return json(page(row));
    }
    return json({ message: 'no existe' }, 404);
  };
  return { state, fetchImpl };
}

let notion: ReturnType<typeof fakeNotion>;
let habits: { read: (a: string, b: string) => Promise<{ habits: { id: string; name: string; emoji: string; goal: number }[]; days: Record<string, string[]> }>; set: (d: unknown, id: unknown, done: unknown) => Promise<void> };
beforeEach(() => {
  notion = fakeNotion();
  habits = createHabits(createNotion({ token: 't', fetchImpl: notion.fetchImpl, wait: async () => {} }), 'db');
});

describe('leer hábitos', () => {
  it('toma orden, ícono y meta de la lista de la página, y las casillas de la base', async () => {
    const { habits: list } = await habits.read('2026-12-21', '2026-12-27');
    expect(list.map((h) => [h.id, h.name, h.emoji, h.goal])).toEqual([
      ['d1', 'Dormir bien', '🌙', 7],
      ['e1', 'Ejercicio', '🏋️', 4],
      ['p1', 'Piano', '🎹', 7],
    ]);
  });
  it('refleja hábitos agregados, renombrados y borrados en Notion', async () => {
    await habits.read('2026-12-21', '2026-12-27');
    delete notion.state.columns.e1;
    notion.state.columns.p1 = 'Piano y canto';
    notion.state.columns.n1 = '🥕 Verduras';
    const { habits: list } = await habits.read('2026-12-21', '2026-12-27');
    expect(list.map((h) => h.name)).toEqual(['Dormir bien', 'Piano y canto', 'Verduras']);
    expect(list[2].emoji).toBe('🥕');
  });
  it('usa la fila más antigua si un día está repetido', async () => {
    notion.state.rows.push({ id: 'a', date: '2026-12-26', marks: { p1: true } }, { id: 'b', date: '2026-12-26', marks: {} });
    expect((await habits.read('2026-12-21', '2026-12-27')).days['2026-12-26']).toEqual(['p1']);
  });
  it('rechaza fechas raras o rangos enormes', async () => {
    await expect(habits.read('hoy', '2026-12-27')).rejects.toMatchObject({ status: 400 });
    await expect(habits.read('2020-01-01', '2026-12-27')).rejects.toMatchObject({ status: 400 });
    expect(isDate('2027-02-30')).toBe(false);
  });
});

describe('marcar hábitos', () => {
  it('crea una sola fila, enlazada a su mes, aunque lleguen varios toques juntos', async () => {
    await Promise.all([habits.set('2027-01-01', 'p1', true), habits.set('2027-01-01', 'd1', true), habits.set('2027-01-01', 'e1', true)]);
    expect(notion.state.rows).toEqual([{ id: 'r1', date: '2027-01-01', month: 'ene27', marks: { p1: true, d1: true, e1: true } }]);
  });
  it('respeta el último toque', async () => {
    await Promise.all([habits.set('2027-01-01', 'p1', true), habits.set('2027-01-01', 'p1', false)]);
    expect(notion.state.rows[0].marks.p1).toBe(false);
  });
  it('se recupera si la fila se borró o la casilla se renombró', async () => {
    await habits.set('2027-01-01', 'p1', true);
    notion.state.rows[0].trashed = true;
    await habits.set('2027-01-01', 'p1', true);
    expect(notion.state.rows.filter((r) => !r.trashed)).toHaveLength(1);
    notion.state.columns.p1 = 'Piano diario';
    await habits.set('2027-01-01', 'p1', false);
    expect(notion.state.rows.find((r) => !r.trashed)!.marks.p1).toBe(false);
  });
  it('reintenta cuando Notion pide esperar', async () => {
    notion.state.limit = 2;
    await habits.set('2027-01-01', 'p1', true);
    expect(notion.state.rows[0].marks.p1).toBe(true);
  });
  it('rechaza datos inválidos y hábitos que no existen', async () => {
    await expect(habits.set('2027-13-01', 'p1', true)).rejects.toMatchObject({ status: 400 });
    await expect(habits.set('2027-01-01', 'p1', 'sí')).rejects.toMatchObject({ status: 400 });
    await expect(habits.set('2027-01-01', 'x', true)).rejects.toMatchObject({ status: 404 });
    expect(notion.state.rows).toHaveLength(0);
  });
});

it('entiende los renglones de la lista', () => {
  expect(parseItem('📓 Journaling — 2-3 min')).toEqual({ emoji: '📓', name: 'Journaling', detail: '2-3 min', goal: 7 });
  expect(parseItem('Leer: 3 días a la semana')).toMatchObject({ emoji: '', name: 'Leer', goal: 3 });
});
