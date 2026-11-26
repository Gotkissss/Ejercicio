/**
 * Proveedor de videos de técnica.
 *
 * Por defecto solo genera enlaces de búsqueda (YouTube y MuscleWiki vía Google):
 * no requiere llaves ni internet para construir la URL.
 *
 * Integración opcional con la API oficial de MuscleWiki (https://api.musclewiki.com):
 *  - Se activa SOLO si el servidor tiene la variable de entorno MUSCLEWIKI_API_KEY.
 *  - El navegador nunca ve la llave: llama a /api/musclewiki/search del servidor,
 *    que agrega el header `X-API-Key`.
 *  - /api/config indica si está activa ({ musclewiki: true }).
 *
 * Nota: musclewiki.com bloquea las comprobaciones automáticas, así que no hay un
 * patrón de búsqueda del sitio verificado; por eso se usa `site:musclewiki.com` en Google.
 */

export interface VideoLink {
  label: string;
  url: string;
  source: 'youtube' | 'musclewiki' | 'musclewiki-api';
}

export function youtubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function musclewikiSearchUrl(nameEn: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(`site:musclewiki.com ${nameEn}`)}`;
}

/** Enlaces básicos para un ejercicio de gimnasio. */
export function exerciseVideoLinks(nameEn: string): VideoLink[] {
  return [
    { label: 'Ver video (YouTube)', url: youtubeSearchUrl(`${nameEn} proper form`), source: 'youtube' },
    { label: 'Ver en MuscleWiki', url: musclewikiSearchUrl(nameEn), source: 'musclewiki' },
  ];
}

// ---------- API opcional de MuscleWiki ----------

let configPromise: Promise<{ musclewiki: boolean }> | null = null;

export function loadServerConfig(): Promise<{ musclewiki: boolean }> {
  if (!configPromise) {
    // En desarrollo (npm run dev) no hay servidor Express detrás: MuscleWiki queda apagado.
    if (import.meta.env.DEV) return (configPromise = Promise.resolve({ musclewiki: false }));
    configPromise = fetch('/api/config', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : { musclewiki: false }))
      .then((j) => ({ musclewiki: Boolean(j?.musclewiki) }))
      .catch(() => ({ musclewiki: false }));
  }
  return configPromise;
}

/** Busca recursivamente URLs de video (.mp4) dentro de la respuesta de la API. */
export function extractVideoUrls(value: unknown, found: string[] = []): string[] {
  if (typeof value === 'string') {
    if (/^https:\/\/api\.musclewiki\.com\/stream\/.+\.mp4(\?.*)?$/i.test(value) && !found.includes(value)) found.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((v) => extractVideoUrls(v, found));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((v) => extractVideoUrls(v, found));
  }
  return found;
}

const apiCache = new Map<string, Promise<VideoLink[]>>();

/** Videos de la API oficial (vía el servidor). Devuelve [] si está desactivada o falla. */
export function fetchMuscleWikiVideos(nameEn: string): Promise<VideoLink[]> {
  const cached = apiCache.get(nameEn);
  if (cached) return cached;
  const p = loadServerConfig().then(async (cfg) => {
    if (!cfg.musclewiki) return [];
    try {
      const res = await fetch(`/api/musclewiki/search?q=${encodeURIComponent(nameEn)}`, { credentials: 'same-origin' });
      if (!res.ok) return [];
      const urls = extractVideoUrls(await res.json()).slice(0, 2);
      return urls.map((u, i) => ({
        label: `MuscleWiki (oficial) ${i + 1}`,
        url: `/api/musclewiki/video?url=${encodeURIComponent(u)}`,
        source: 'musclewiki-api' as const,
      }));
    } catch {
      return [];
    }
  });
  apiCache.set(nameEn, p);
  return p;
}
