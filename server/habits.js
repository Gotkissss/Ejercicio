// Puente entre la app y el Habit Tracker de Notion. El token vive solo en el
// servidor. Notion es la fuente de verdad: los hábitos son las casillas de la
// base de datos, y su ícono, descripción y orden salen de la lista de la página.
const API = 'https://api.notion.com/v1';
const VERSION = '2022-06-28';
const LIST_TTL = 5 * 60_000;
const DB_TTL = 30_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export class HabitsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const plain = (rich = []) => rich.map((r) => r.plain_text).join('').trim();
/** "🌙 Dormir bien" y "Dormir bien " son el mismo hábito. */
const key = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();

/** "🏋️ Ejercicio: entrenar 4-5 veces por semana." → ícono, nombre, descripción y meta semanal. */
export function parseItem(text) {
  const [, emojis = '', rest] = text.trim().match(/^([^\p{L}\p{N}]*)(.*)$/su);
  const cut = rest.search(/:|\s[—–-]\s/);
  const name = (cut === -1 ? rest : rest.slice(0, cut)).trim();
  const detail = cut === -1 ? '' : rest.slice(cut).replace(/^[\s:—–-]+/, '').trim();
  const times = detail.match(/(\d+)(?:\s*(?:-|–|a|o)\s*\d+)?\s*(?:veces|días|dias)\s*(?:por|a la|\/)\s*semana/i);
  return { emoji: emojis.trim(), name, detail, goal: times ? Math.min(7, Math.max(1, Number(times[1]))) : 7 };
}

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function createHabits({ token, databaseId = '', fetchImpl = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let db = null; // { at, value }
  let list = null; // { at, value }
  const rowIds = new Map(); // fecha → id de su fila
  const queues = new Map(); // fecha → último guardado, para no crear dos filas del mismo día

  async function notion(method, path, body, attempt = 0) {
    let res;
    try {
      res = await fetchImpl(API + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new HabitsError(502, 'No se pudo conectar con Notion.');
    }
    if (res.status === 429 && attempt < 3) {
      await wait((Number(res.headers.get('retry-after')) || 1) * 1000);
      return notion(method, path, body, attempt + 1);
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    if (res.status === 401) throw new HabitsError(502, 'Notion rechazó el token. Revisa NOTION_TOKEN.');
    if (res.status === 403 || res.status === 404) throw new HabitsError(502, 'La conexión de Notion no tiene acceso al Habit Tracker.');
    throw new HabitsError(res.status === 400 ? 409 : 502, data.message || `Notion respondió ${res.status}.`);
  }

  async function all(path, body) {
    const out = [];
    let cursor;
    do {
      const page = body
        ? await notion('POST', path, { ...body, page_size: 100, ...(cursor && { start_cursor: cursor }) })
        : await notion('GET', `${path}?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`);
      out.push(...page.results);
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
    return out;
  }

  const boxes = (d) => Object.entries(d.properties).filter(([name, p]) => p.type === 'checkbox' && key(name) !== 'checkbox');

  async function database(fresh = false) {
    if (!fresh && db && Date.now() - db.at < DB_TTL) return db.value;
    let raw;
    if (databaseId || db) raw = await notion('GET', `/databases/${databaseId || db.value.id}`);
    else {
      const found = (await all('/search', { filter: { property: 'object', value: 'database' } })).filter(
        (d) => /h[aá]bit/i.test(plain(d.title)) && boxes(d).length >= 2 && Object.values(d.properties).some((p) => p.type === 'date'),
      );
      raw = found[0];
      if (!raw) throw new HabitsError(502, 'No encontré el Habit Tracker. Conecta la integración a esa página en Notion.');
    }
    const props = Object.entries(raw.properties);
    const date = props.find(([, p]) => p.type === 'date')?.[0];
    if (!date) throw new HabitsError(502, 'El Habit Tracker no tiene una columna de fecha.');
    const month = props.find(([name, p]) => p.type === 'relation' && /month|mes/i.test(name));
    const value = {
      id: raw.id,
      parent: raw.parent,
      date,
      month: month && { name: month[0], databaseId: month[1].relation.database_id },
      habits: boxes(raw).map(([name, p]) => ({ id: p.id, property: name })),
    };
    db = { at: Date.now(), value };
    return value;
  }

  /** Viñetas de una página, entrando solo a columnas y recuadros. */
  async function bullets(blockId, depth = 0) {
    const out = [];
    for (const b of await all(`/blocks/${blockId}/children`)) {
      if (b.type === 'bulleted_list_item') out.push(parseItem(plain(b.bulleted_list_item.rich_text)));
      else if (b.has_children && depth < 4 && ['column_list', 'column', 'callout', 'toggle'].includes(b.type)) out.push(...(await bullets(b.id, depth + 1)));
    }
    return out;
  }

  /** Busca "Habit List" subiendo desde la base de datos hasta la página que la contiene. */
  async function habitList(d) {
    if (list && Date.now() - list.at < LIST_TTL) return list.value;
    const names = new Set(d.habits.map((h) => key(h.property)));
    let parent = d.parent;
    let value = [];
    for (let hops = 0; parent && hops < 8 && !value.length; hops++) {
      if (parent.type === 'page_id') {
        value = (await bullets(parent.page_id)).filter((item) => names.has(key(item.name)));
        if (!value.length) parent = (await notion('GET', `/pages/${parent.page_id}`)).parent;
      } else if (parent.type === 'block_id') parent = (await notion('GET', `/blocks/${parent.block_id}`)).parent;
      else break;
    }
    list = { at: Date.now(), value };
    return value;
  }

  const rowsBetween = (d, from, to) =>
    all(`/databases/${d.id}/query`, {
      filter: {
        and: [
          { property: d.date, date: { on_or_after: from } },
          { property: d.date, date: { on_or_before: to } },
        ],
      },
      sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
    });

  const dateOf = (d, row) => row.properties[d.date]?.date?.start?.slice(0, 10);

  async function read(from, to) {
    if (!isDate(from) || !isDate(to) || from > to || Date.parse(to) - Date.parse(from) > 62 * 86_400_000) throw new HabitsError(400, 'Fechas inválidas.');
    const d = await database(true);
    const [rows, items] = await Promise.all([
      rowsBetween(d, from, to),
      habitList(d).catch(() => list?.value ?? []), // sin la lista la app funciona igual, solo que sin descripciones
    ]);
    const order = new Map(items.map((item, i) => [key(item.name), i]));
    const habits = d.habits
      .map((h) => {
        const own = parseItem(h.property);
        const item = items[order.get(key(own.name))] ?? own;
        return { id: h.id, name: own.name, emoji: item.emoji || own.emoji, detail: item.detail, goal: item.goal };
      })
      .sort((a, b) => (order.get(key(a.name)) ?? 99) - (order.get(key(b.name)) ?? 99) || a.name.localeCompare(b.name, 'es'));
    const days = {};
    for (const row of rows) {
      const date = dateOf(d, row);
      if (!date || days[date]) continue; // si un día está repetido manda la fila más antigua
      rowIds.set(date, row.id);
      days[date] = d.habits.filter((h) => row.properties[h.property]?.checkbox).map((h) => h.id);
    }
    return { habits, days };
  }

  async function createRow(d, date, properties) {
    if (d.month) {
      const [y, m] = date.split('-').map(Number);
      const months = await all(`/databases/${d.month.databaseId}/query`, {});
      const page = months.find((p) => plain(Object.values(p.properties).find((x) => x.type === 'title')?.title) === `${MONTHS[m - 1]} ${y}`);
      if (page) properties[d.month.name] = { relation: [{ id: page.id }] };
    }
    const row = await notion('POST', '/pages', { parent: { database_id: d.id }, properties: { ...properties, [d.date]: { date: { start: date } } } });
    rowIds.set(date, row.id);
  }

  async function save(date, id, done) {
    let d = await database();
    let habit = d.habits.find((h) => h.id === id);
    if (!habit) {
      d = await database(true);
      habit = d.habits.find((h) => h.id === id);
    }
    if (!habit) throw new HabitsError(404, 'Ese hábito ya no existe en Notion.');
    const properties = { [habit.property]: { checkbox: done } };
    if (rowIds.has(date)) {
      try {
        await notion('PATCH', `/pages/${rowIds.get(date)}`, { properties });
        return;
      } catch (e) {
        // Fila borrada o casilla renombrada desde la última lectura: se busca de nuevo una vez.
        if (e.status !== 409 && !/acceso/.test(e.message)) throw e;
        rowIds.delete(date);
        d = await database(true);
        habit = d.habits.find((h) => h.id === id);
        if (!habit) throw new HabitsError(404, 'Ese hábito ya no existe en Notion.');
      }
    }
    const fresh = { [habit.property]: { checkbox: done } };
    const row = (await rowsBetween(d, date, date))[0];
    if (!row) return createRow(d, date, fresh);
    rowIds.set(date, row.id);
    await notion('PATCH', `/pages/${row.id}`, { properties: fresh });
  }

  function set(date, id, done) {
    if (!isDate(date) || typeof id !== 'string' || typeof done !== 'boolean') return Promise.reject(new HabitsError(400, 'Datos inválidos.'));
    const run = (queues.get(date) ?? Promise.resolve()).catch(() => {}).then(() => save(date, id, done));
    queues.set(date, run);
    const clean = () => queues.get(date) === run && queues.delete(date);
    run.then(clean, clean);
    return run;
  }

  return { read, set };
}
