// Puente entre la app y el panel de avance (avances.tekras.net). El panel es quien
// sabe qué tareas asignó tu jefe, tu jornada y a qué teléfonos avisar; las tareas
// viven en Notion. El pase del panel queda en una cookie que el teléfono no puede leer.
const NOTION = 'https://api.notion.com/v1';
const DAY = 86_400_000;
const AHEAD_DAYS = 45;

export class TekrasError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Lo que necesita el teléfono: pendientes, lo de hoy y lo que viene. */
export function forPhone(state) {
  const { today, tasks, assigned, tagColors, shift, pushKey } = state;
  const boss = new Map(assigned.map((a) => [a.id, a]));
  const limit = addDays(today, AHEAD_DAYS);
  return {
    linked: true,
    today,
    pushKey,
    shift,
    tasks: tasks
      .filter((t) => (t.done ? t.date === today || (t.date < today && Date.parse(t.lastEdited) > Date.now() - DAY) : t.date <= limit))
      .map((t) => ({
        id: t.id,
        title: t.title,
        date: t.date,
        done: t.done,
        tags: t.tags.map((name) => ({ name, color: tagColors?.[name] ?? 'default' })),
        boss: boss.has(t.id) ? { at: boss.get(t.id).at, note: boss.get(t.id).note } : null,
      })),
  };
}

export function createTekras({ panelUrl, notionToken, fetchImpl = fetch }) {
  async function panel(pass, path, body) {
    let res;
    try {
      res = await fetchImpl(`${panelUrl}/api/app/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { ...(pass && { Authorization: `Bearer ${pass}` }), ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new TekrasError(502, 'No se pudo conectar con el panel.');
    }
    const data = await res.json().catch(() => null);
    if (res.ok && data) return data;
    if (res.status === 401) throw new TekrasError(409, 'Vincula la app con el panel.', 'unlinked');
    throw new TekrasError(res.status === 403 || res.status === 429 || res.status === 400 ? res.status : 502, data?.error || 'El panel no respondió bien.');
  }

  const state = (pass, refresh) => panel(pass, `state${refresh ? '?refresh=1' : ''}`);

  async function setDone(pass, id, done) {
    if (typeof id !== 'string' || typeof done !== 'boolean') throw new TekrasError(400, 'Datos inválidos.');
    if (!notionToken) throw new TekrasError(503, 'Falta NOTION_TOKEN en el servidor.');
    const now = await state(pass);
    // Solo se tocan tareas que el panel reconoce, nunca otra página de tu Notion.
    if (!now.tasks.some((t) => t.id === id)) throw new TekrasError(404, 'Esa tarea ya no está en Notion.');
    let res;
    try {
      res = await fetchImpl(`${NOTION}/pages/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${notionToken}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties: { [now.doneColumn || 'Done']: { checkbox: done } } }),
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new TekrasError(502, 'No se pudo conectar con Notion.');
    }
    if (!res.ok) throw new TekrasError(502, 'Notion no guardó el cambio.');
    return forPhone(await state(pass, true));
  }

  return {
    link: async (key) => (await panel(null, 'link', { key: String(key ?? '').trim() })).token,
    read: async (pass, refresh) => forPhone(await state(pass, refresh)),
    setDone,
    async shift(pass, action) {
      await panel(pass, 'shift', { action });
      return forPhone(await state(pass));
    },
    push: (pass, action, body) => panel(pass, `push/${action}`, body),
  };
}
