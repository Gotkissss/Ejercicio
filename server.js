// Servidor mínimo para producción (Railway): sirve el build estático de Vite,
// protege todo con HTTP Basic Auth si APP_USER y APP_PASSWORD existen, y
// expone un proxy opcional a la API de MuscleWiki (apagado por defecto).
import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { createHabits } from './server/habits.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const APP_USER = process.env.APP_USER || '';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const AUTH_ENABLED = Boolean(APP_USER && APP_PASSWORD);
const MUSCLEWIKI_API_KEY = process.env.MUSCLEWIKI_API_KEY || '';
const MUSCLEWIKI_BASE = 'https://api.musclewiki.com';
const NOTION_TOKEN = process.env.NOTION_TOKEN || '';
// Los hábitos leen y escriben en Notion: sin contraseña no se activan, para que
// nadie con el enlace pueda tocarlos. HABITS_OPEN=1 es solo para probar en local.
const HABITS_ALLOWED = AUTH_ENABLED || process.env.HABITS_OPEN === '1';
const habits = NOTION_TOKEN ? createHabits({ token: NOTION_TOKEN, databaseId: process.env.NOTION_HABITS_DB }) : null;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    timingSafeEqual(ba, ba); // tiempo constante aunque la longitud no coincida
    return false;
  }
  return timingSafeEqual(ba, bb);
}

if (AUTH_ENABLED) {
  app.use((req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, encoded] = header.split(' ');
    if (scheme === 'Basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const sep = decoded.indexOf(':');
      const user = decoded.slice(0, sep);
      const pass = decoded.slice(sep + 1);
      if (sep > -1 && safeEqual(user, APP_USER) && safeEqual(pass, APP_PASSWORD)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Mi Rutina", charset="UTF-8"');
    res.status(401).send('Autenticación requerida');
  });
}

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// Configuración pública para el cliente (nunca expone la llave).
app.get('/api/config', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ musclewiki: Boolean(MUSCLEWIKI_API_KEY) });
});

// Hábitos (Notion). GET devuelve los hábitos y los días; PUT marca o desmarca uno.
app.use('/api/habits', express.json({ limit: '4kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!habits) return res.status(503).json({ code: 'no-token', error: 'Falta NOTION_TOKEN en el servidor.' });
  if (!HABITS_ALLOWED) return res.status(503).json({ code: 'no-password', error: 'Faltan APP_USER y APP_PASSWORD en el servidor.' });
  next();
});
const answer = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    if (!err.status) console.error('[habits]', err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Error inesperado.' });
  }
};
app.get('/api/habits', answer((req) => habits.read(req.query.from, req.query.to)));
app.put(
  '/api/habits',
  answer(async (req) => {
    const { date, id, done } = req.body ?? {};
    await habits.set(date, id, done);
    return { ok: true };
  }),
);

// Proxy opcional a MuscleWiki: el cliente pide /api/musclewiki/search?q=...
// y el servidor agrega el header X-API-Key. Solo existe si hay llave.
app.get('/api/musclewiki/search', async (req, res) => {
  if (!MUSCLEWIKI_API_KEY) return res.status(404).json({ error: 'MuscleWiki desactivado' });
  const q = String(req.query.q || '').slice(0, 100).trim();
  if (q.length < 2) return res.status(400).json({ error: 'Consulta muy corta' });
  try {
    const url = `${MUSCLEWIKI_BASE}/search?q=${encodeURIComponent(q)}&limit=3`;
    const upstream = await fetch(url, {
      headers: { 'X-API-Key': MUSCLEWIKI_API_KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    const body = await upstream.text();
    res.status(upstream.status).type('application/json').send(body);
  } catch (err) {
    res.status(502).json({ error: 'No se pudo contactar a MuscleWiki' });
  }
});

// Los videos de la API también requieren la llave: el servidor los transmite.
// Solo se permiten URLs del dominio de la API (evita usarlo como proxy abierto).
app.get('/api/musclewiki/video', async (req, res) => {
  if (!MUSCLEWIKI_API_KEY) return res.status(404).end();
  const url = String(req.query.url || '');
  if (!url.startsWith(`${MUSCLEWIKI_BASE}/stream/`)) return res.status(400).end();
  try {
    const upstream = await fetch(url, { headers: { 'X-API-Key': MUSCLEWIKI_API_KEY } });
    if (!upstream.ok || !upstream.body) return res.status(upstream.status || 502).end();
    res.status(200).type(upstream.headers.get('content-type') || 'video/mp4');
    Readable.fromWeb(upstream.body).pipe(res);
  } catch {
    res.status(502).end();
  }
});

if (!existsSync(DIST)) {
  console.warn('⚠️  No existe dist/. Ejecuta "npm run build" antes de "npm start".');
}

// El service worker y el HTML nunca se cachean para que las actualizaciones lleguen.
app.use(
  express.static(DIST, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.includes(`${join('dist', 'assets')}`)) {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.set('Cache-Control', 'no-cache');
      }
      if (filePath.endsWith('.webmanifest')) res.type('application/manifest+json');
    },
  }),
);

// Fallback de SPA: cualquier GET que no sea un archivo devuelve index.html.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  res.set('Cache-Control', 'no-cache');
  res.sendFile(join(DIST, 'index.html'), (err) => {
    if (err) res.status(404).send('Build no encontrado. Ejecuta "npm run build".');
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Mi Rutina escuchando en el puerto ${PORT}`);
  console.log(`Basic Auth: ${AUTH_ENABLED ? 'activado' : 'desactivado (APP_USER/APP_PASSWORD no definidos)'}`);
  console.log(`MuscleWiki API: ${MUSCLEWIKI_API_KEY ? 'activada' : 'desactivada'}`);
  console.log(`Hábitos (Notion): ${!habits ? 'desactivados (falta NOTION_TOKEN)' : HABITS_ALLOWED ? 'activados' : 'bloqueados (faltan APP_USER y APP_PASSWORD)'}`);
  // Deja listo lo que tarda (encontrar la base y leer la lista) antes de la primera visita.
  const today = new Date().toISOString().slice(0, 10);
  if (HABITS_ALLOWED) habits?.read(today, today).catch((err) => console.error('[habits]', err.message));
});
