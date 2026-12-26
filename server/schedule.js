// Horario semanal de Notion ("My Class Schedule"): una columna por día, con el nombre
// del día como imagen (Monday.png…), y una tarjeta por actividad con su nombre y horas.
// Lo completado va en la columna "Horario" del Habit Tracker, una fila por día:
// "Gimnasio #1a2b3c4d · Trabajar #5e6f7a8b". El widget de la compu usa el mismo formato.
import { isDate } from './habits.js';
import { NotionError, plain } from './notion.js';

const COLUMN = 'Horario';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MAX_AGE = 3 * 3_600_000; // releer todo al menos cada 3 horas
const CHECK_EVERY = 20_000;
const MIDNIGHT = 1440;

/** Parte final del id de la tarjeta: corta, y distinta en cada una. */
export const shortId = (id) => id.replace(/-/g, '').slice(-8);

/** "1:30pm – 3:20pm" → minutos desde medianoche. Si falta am/pm en una hora, usa el de la otra. */
export function parseRange(text) {
  const times = [...text.matchAll(/(\d{1,2}):(\d{2})\s*(am|pm)?/gi)].map((m) => ({ h: +m[1], m: +m[2], ap: m[3]?.toLowerCase() }));
  if (!times.length) return null;
  const [a, b] = times;
  if (b) {
    a.ap ??= b.ap;
    b.ap ??= a.ap;
  }
  const minutes = (t) => (t.ap ? (t.h % 12) + (t.ap === 'pm' ? 12 : 0) : t.h) * 60 + t.m;
  const start = minutes(a);
  const end = b ? minutes(b) : null;
  return { start, end: end !== null && end <= start ? end + MIDNIGHT : end };
}

export const doneIds = (text) => [...(text ?? '').matchAll(/#([0-9a-f]{8})\b/g)].map((m) => m[1]);

/** Agrega o quita una actividad del texto, sin tocar las demás. */
export function editDone(text, id, name, done) {
  const rest = (text ?? '')
    .split(' · ')
    .map((s) => s.trim())
    .filter((s) => s && !s.endsWith(`#${id}`));
  return (done ? [...rest, `${name.replace(/[#·]/g, ' ').trim()} #${id}`] : rest).join(' · ');
}

export function createSchedule({ notion, all }, habits, pageId = '') {
  let page = pageId;
  let cached = null; // { edited, at, week }
  let loading = null;
  let checked = 0;

  const text = (b) => plain(b[b.type]?.rich_text);
  const children = (id) => all(`/blocks/${id}/children`);

  async function findPage() {
    if (page) return page;
    const found = (await all('/search', { query: 'Schedule', filter: { property: 'object', value: 'page' } })).find((p) =>
      /schedule|horario/i.test(plain(Object.values(p.properties).find((x) => x.type === 'title')?.title)),
    );
    if (!found) throw new NotionError(502, 'No encontré tu horario. Conecta la integración a «My Class Schedule» en Notion.');
    return (page = found.id);
  }

  async function items(callouts) {
    const out = new Array(callouts.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (next < callouts.length) {
          const i = next++;
          const c = callouts[i];
          const kids = c.has_children ? await children(c.id) : [];
          const lines = kids.map(text).filter(Boolean);
          const name = kids.filter((k) => k.type.startsWith('heading')).map(text).find(Boolean) ?? (text(c) || lines[0]);
          const range = parseRange(lines.find((l) => /\d{1,2}:\d{2}/.test(l)) ?? '');
          if (name && range) out[i] = { id: shortId(c.id), name, ...range };
        }
      }),
    );
    // Con una sola hora ("Despertarse 5:00am") dura hasta la siguiente actividad.
    const list = out.filter(Boolean);
    list.forEach((item, i) => (item.end ??= list[i + 1]?.start ?? MIDNIGHT));
    return list;
  }

  function dayOf(blocks) {
    for (const b of blocks) {
      const source = b.type === 'image' ? (b.image.file?.url ?? b.image.external?.url ?? '').split('?')[0] : text(b);
      const day = DAYS.findIndex((d) => source.toLowerCase().includes(d));
      if (day !== -1) return day;
    }
    return null;
  }

  async function fetchWeek(id) {
    const week = {};
    for (const list of (await children(id)).filter((b) => b.type === 'column_list')) {
      for (const column of await children(list.id)) {
        const blocks = await children(column.id);
        const day = dayOf(blocks);
        if (day === null) continue;
        const callouts = blocks.filter((b) => b.type === 'callout');
        week[day] = { color: (callouts[0]?.callout.color ?? 'default').replace('_background', ''), items: await items(callouts) };
      }
    }
    return week;
  }

  function reload(id, edited) {
    loading ??= fetchWeek(id)
      .then((week) => (cached = { edited, at: Date.now(), week }))
      .finally(() => (loading = null));
    return loading;
  }

  /** La semana. Leerla completa tarda ~10 s: si ya hay una, se entrega y se actualiza por detrás. */
  async function current() {
    if (!cached || Date.now() - checked > CHECK_EVERY) {
      const id = await findPage();
      const { last_edited_time: edited } = await notion('GET', `/pages/${id}`);
      checked = Date.now();
      if (!cached) await reload(id, edited);
      else if (cached.edited !== edited || Date.now() - cached.at > MAX_AGE) reload(id, edited).catch((err) => console.error('[schedule]', err.message));
    }
    return cached.week;
  }

  async function read(from, to) {
    if (!isDate(from) || !isDate(to) || from > to || Date.parse(to) - Date.parse(from) > 31 * 86_400_000) throw new NotionError(400, 'Fechas inválidas.');
    const [week, texts] = await Promise.all([current(), habits.readText(COLUMN, from, to)]);
    return { week, updating: Boolean(loading), days: Object.fromEntries(Object.entries(texts).map(([date, t]) => [date, doneIds(t)])) };
  }

  async function set(date, id, done) {
    if (!isDate(date) || typeof done !== 'boolean') throw new NotionError(400, 'Datos inválidos.');
    const item = Object.values(await current())
      .flatMap((d) => d.items)
      .find((i) => i.id === id);
    if (!item) throw new NotionError(404, 'Esa actividad ya no está en tu horario.');
    await habits.editText(COLUMN, date, (t) => editDone(t, id, item.name, done));
  }

  return { read, set };
}
