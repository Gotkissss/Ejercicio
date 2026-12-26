// Cliente mínimo de Notion para los hábitos y el horario. El token vive solo aquí.
const API = 'https://api.notion.com/v1';
const VERSION = '2022-06-28';

export class NotionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const plain = (rich = []) => rich.map((r) => r.plain_text).join('').trim();

export function createNotion({ token, fetchImpl = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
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
      throw new NotionError(502, 'No se pudo conectar con Notion.');
    }
    if (res.status === 429 && attempt < 3) {
      await wait((Number(res.headers.get('retry-after')) || 1) * 1000);
      return notion(method, path, body, attempt + 1);
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    if (res.status === 401) throw new NotionError(502, 'Notion rechazó el token. Revisa NOTION_TOKEN.');
    if (res.status === 403 || res.status === 404) throw new NotionError(502, 'La conexión de Notion no tiene acceso a esa página.');
    throw new NotionError(res.status === 400 ? 409 : 502, data.message || `Notion respondió ${res.status}.`);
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

  return { notion, all };
}
