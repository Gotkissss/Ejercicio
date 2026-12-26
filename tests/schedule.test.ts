import { describe, expect, it } from 'vitest';
import { atMinute, clock, lasting, type Slot } from '../src/lib/schedule';
// @ts-expect-error módulo JS del servidor, sin tipos
import { createSchedule, doneIds, editDone, parseRange, shortId } from '../server/schedule.js';

const rich = (s: string) => ({ rich_text: [{ plain_text: s }] });
const id = (n: number) => `442c90dc-03cf-8142-b9ab-0000000000${String(n).padStart(2, '0')}`;

function setup() {
  let edited = 'v1';
  let calls = 0;
  const texts: Record<string, string> = {};
  const cards: Record<string, [string, string][]> = {
    Monday: [['Despertarse', '🕒 5:00am'], ['Trabajar', '🕒 5:15am – 9:15am'], ['Trabajar', '🕒 9:45am – 1:45pm'], ['Dormir', '🕒 10:30pm']],
    Saturday1: [['Gimnasio', ' 08:00am – 09:00am']],
  };
  const blocks: Record<string, unknown[]> = {};
  const build = () => {
    let n = 0;
    blocks.page = [{ id: 'list', type: 'column_list' }];
    blocks.list = Object.keys(cards).map((k) => ({ id: k, type: 'column' }));
    for (const [day, list] of Object.entries(cards)) {
      blocks[day] = [
        { id: `i${day}`, type: 'image', image: { file: { url: `https://x/${day}.png?firma=friday` } } },
        ...list.map(([name, time]) => {
          const c = id(++n);
          blocks[c] = [{ type: 'heading_3', heading_3: rich(name) }, { type: 'paragraph', paragraph: rich(time) }];
          return { id: c, type: 'callout', has_children: true, callout: { color: 'blue_background', rich_text: [] } };
        }),
      ];
    }
  };
  build();
  const all = async (path: string) => {
    calls++;
    return path === '/search' ? [{ id: 'page', properties: { title: { type: 'title', title: [{ plain_text: 'My Class Schedule' }] } } }] : blocks[path.split('/')[2]];
  };
  const notion = async () => ({ last_edited_time: edited });
  const habits = {
    readText: async () => ({ ...texts }),
    editText: async (_c: string, date: string, edit: (t: string) => string) => void (texts[date] = edit(texts[date] ?? '')),
  };
  return { schedule: createSchedule({ notion, all }, habits), cards, texts, build, edit: () => (edited = 'v2'), calls: () => calls };
}

describe('horario del servidor', () => {
  it('lee días, horas y colores de la página', async () => {
    const { schedule } = setup();
    const { week } = await schedule.read('2026-12-21', '2026-12-27');
    expect(Object.keys(week)).toEqual(['1', '6']);
    expect(week[1].color).toBe('blue');
    expect(week[1].items.map((i: Slot) => [i.name, i.start, i.end])).toEqual([['Despertarse', 300, 315], ['Trabajar', 315, 555], ['Trabajar', 585, 825], ['Dormir', 1350, 1440]]);
    expect(new Set(week[1].items.map((i: Slot) => i.id)).size).toBe(4);
  });
  it('marca y desmarca solo la actividad tocada, aunque el nombre se repita', async () => {
    const { schedule, texts } = setup();
    const [, first, second] = (await schedule.read('2026-12-21', '2026-12-27')).week[1].items;
    await schedule.set('2026-12-21', first.id, true);
    await schedule.set('2026-12-21', second.id, true);
    expect(texts['2026-12-21']).toBe(`Trabajar #${first.id} · Trabajar #${second.id}`);
    await schedule.set('2026-12-21', first.id, false);
    expect((await schedule.read('2026-12-21', '2026-12-27')).days['2026-12-21']).toEqual([second.id]);
  });
  it('rechaza actividades y fechas que no existen', async () => {
    const { schedule, texts } = setup();
    await expect(schedule.set('2026-12-21', 'ffffffff', true)).rejects.toMatchObject({ status: 404 });
    await expect(schedule.set('2026-13-21', 'ffffffff', true)).rejects.toMatchObject({ status: 400 });
    expect(texts).toEqual({});
  });
  it('no relee la página si no cambió', async () => {
    const { schedule, calls } = setup();
    await schedule.read('2026-12-21', '2026-12-27');
    const before = calls();
    await schedule.read('2026-12-21', '2026-12-27');
    expect(calls()).toBe(before);
  });
});

describe('formato compartido con el widget', () => {
  it('conserva lo que no conoce', () => {
    expect(editDone('Viejo #aaaaaaaa · Otro #bbbbbbbb', 'bbbbbbbb', 'Otro', false)).toBe('Viejo #aaaaaaaa');
    expect(editDone('Otro #bbbbbbbb', 'bbbbbbbb', 'Otro', true)).toBe('Otro #bbbbbbbb');
    expect(doneIds('Pasear #1 · A #aaaaaaaa · texto suelto')).toEqual(['aaaaaaaa']);
    expect(shortId('442c90dc-03cf-8142-b9ab-c24241b4178b')).toBe('41b4178b');
  });
  it('entiende horas incompletas y la medianoche', () => {
    expect(parseRange('01:00pm – 01:30')).toEqual({ start: 780, end: 810 });
    expect(parseRange('10:00pm – 12:00am')).toEqual({ start: 1320, end: 1440 });
    expect(parseRange('sin hora')).toBeNull();
  });
});

describe('ahora y lo que sigue', () => {
  const items: Slot[] = [{ id: 'a', name: 'A', start: 300, end: 315 }, { id: 'b', name: 'B', start: 315, end: 555 }, { id: 'c', name: 'C', start: 585, end: 600 }];
  it('encuentra la actividad en curso, los huecos y el final', () => {
    const at = (m: number) => [atMinute(items, m).current?.id, atMinute(items, m).next?.id];
    expect([at(100), at(315), at(560), at(700)]).toEqual([[undefined, 'a'], ['b', 'c'], [undefined, 'c'], [undefined, undefined]]);
  });
  it('escribe horas y duraciones', () => {
    expect([clock(0), clock(315), clock(720), clock(1440)]).toEqual(['12:00 am', '5:15 am', '12:00 pm', '12:00 am']);
    expect([lasting(0.2), lasting(42), lasting(65), lasting(240)]).toEqual(['1 min', '42 min', '1 h 05', '4 h']);
  });
});
