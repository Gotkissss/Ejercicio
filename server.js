// Servidor mínimo para producción (Railway): sirve el build estático de Vite,
// pide usuario y contraseña si APP_USER y APP_PASSWORD existen (ver server/session.js), y
// expone un proxy opcional a la API de MuscleWiki (apagado por defecto).
import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { createHabits } from './server/habits.js';
import { createNotion } from './server/notion.js';
import { attachRemote } from './server/remote.js';
import { createSchedule } from './server/schedule.js';
import { createSession, loginPage } from './server/session.js';
import { createTekras } from './server/tekras.js';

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
const tekras = createTekras({ panelUrl: (process.env.PANEL_URL || 'https://avances.tekras.net').replace(/\/+$/, ''), notionToken: NOTION_TOKEN });
const notion = NOTION_TOKEN ? createNotion({ token: NOTION_TOKEN }) : null;
const habits = notion && createHabits(notion, process.env.NOTION_HABITS_DB);
const schedule = notion && createSchedule(notion, habits, process.env.NOTION_SCHEDULE_PAGE);

const session = AUTH_ENABLED ? createSession({ user: APP_USER.trim(), password: APP_PASSWORD }) : null;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // solo se confía en el proxy de Railway

app.get('/healthz', (_req, res) => res.json({ ok: true }));

if (session) {
  // Lo que el teléfono pide sin sesión para instalar la app: solo íconos y manifest.
  const PUBLIC = /^\/(icons\/[\w-]+\.png|icon\.svg|manifest\.webmanifest)$/;

  app.post('/login', express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (session.blocked(req.ip)) return res.status(429).send(loginPage('Demasiados intentos. Espera 15 minutos.'));
    if (!session.login(req.ip, req.body?.user, req.body?.password)) return res.status(401).send(loginPage('Usuario o contraseña incorrectos.'));
    res.append('Set-Cookie', session.cookie(req.secure)).redirect(303, '/');
  });

  app.use((req, res, next) => {
    const issued = session.read(req.headers.cookie);
    if (issued !== null) {
      if (session.stale(issued)) res.append('Set-Cookie', session.cookie(req.secure));
      return next();
    }
    if (PUBLIC.test(req.path)) return next();
    res.set('Cache-Control', 'no-store').status(401);
    if (req.path.startsWith('/api/')) return res.json({ code: 'login', error: 'Tu sesión terminó.' });
    res.send(loginPage());
  });
}

// Configuración pública para el cliente (nunca expone la llave).
app.get('/api/config', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ musclewiki: Boolean(MUSCLEWIKI_API_KEY) });
});

// Hábitos (Notion). GET devuelve los hábitos y los días; PUT marca o desmarca uno.
app.use(['/api/habits', '/api/schedule'], express.json({ limit: '4kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!habits) return res.status(503).json({ code: 'no-token', error: 'Falta NOTION_TOKEN en el servidor.' });
  if (!HABITS_ALLOWED) return res.status(503).json({ code: 'no-password', error: 'Faltan APP_USER y APP_PASSWORD en el servidor.' });
  next();
});
const answer = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    if (!err.status) console.error('[api]', err);
    res.status(err.status || 500).json({ code: err.code, error: err.status ? err.message : 'Error inesperado.' });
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

// Horario (Notion). Lo completado se comparte con el widget de la compu.
app.get('/api/schedule', answer((req) => schedule.read(req.query.from, req.query.to)));
app.put(
  '/api/schedule',
  answer(async (req) => {
    const { date, id, done } = req.body ?? {};
    await schedule.set(date, id, done);
    return { ok: true };
  }),
);

// Trabajo (panel de avance de Tekras). La app se vincula una vez con la clave del panel.
const PASS = 'mi_tekras';
const passCookie = (req, value, days) => `${PASS}=${value}; Path=/api/tekras; Max-Age=${days * 86400}; HttpOnly; SameSite=Lax${req.secure ? '; Secure' : ''}`;
const passOf = (req) => (req.headers.cookie || '').match(/(?:^|;\s*)mi_tekras=([\w.-]+)/)?.[1] ?? null;
app.use('/api/tekras', express.json({ limit: '8kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!HABITS_ALLOWED) return res.status(503).json({ code: 'no-password', error: 'Faltan APP_USER y APP_PASSWORD en el servidor.' });
  next();
});
app.get(
  '/api/tekras',
  answer(async (req, res) => {
    if (!passOf(req)) return { linked: false };
    try {
      return await tekras.read(passOf(req), req.query.refresh === '1');
    } catch (err) {
      if (err.code !== 'unlinked') throw err;
      res.append('Set-Cookie', passCookie(req, '', 0));
      return { linked: false };
    }
  }),
);
app.post(
  '/api/tekras/link',
  answer(async (req, res) => {
    const pass = await tekras.link(req.body?.key);
    res.append('Set-Cookie', passCookie(req, pass, 400));
    return tekras.read(pass);
  }),
);
app.post(
  '/api/tekras/unlink',
  answer(async (req, res) => {
    const endpoint = req.body?.endpoint;
    if (endpoint && passOf(req)) await tekras.push(passOf(req), 'remove', { endpoint }).catch(() => {});
    res.append('Set-Cookie', passCookie(req, '', 0));
    return { linked: false };
  }),
);
app.put('/api/tekras/task', answer((req) => tekras.setDone(passOf(req), req.body?.id, req.body?.done)));
app.post('/api/tekras/shift', answer((req) => tekras.shift(passOf(req), req.body?.action)));
app.post('/api/tekras/push/:action(save|prefs|remove|test)', answer((req) => tekras.push(passOf(req), req.params.action, req.body ?? {})));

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

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Mi Rutina escuchando en el puerto ${PORT}`);
  console.log(`Contraseña: ${AUTH_ENABLED ? 'activada' : 'desactivada (APP_USER/APP_PASSWORD no definidos)'}`);
  console.log(`MuscleWiki API: ${MUSCLEWIKI_API_KEY ? 'activada' : 'desactivada'}`);
  console.log(`Hábitos (Notion): ${!habits ? 'desactivados (falta NOTION_TOKEN)' : HABITS_ALLOWED ? 'activados' : 'bloqueados (faltan APP_USER y APP_PASSWORD)'}`);
  // Deja listo lo que tarda (encontrar la base y leer la lista) antes de la primera visita.
  const today = new Date().toISOString().slice(0, 10);
  if (HABITS_ALLOWED && habits) {
    habits
      .read(today, today)
      .catch((err) => console.error('[habits]', err.message))
      .then(() => schedule.read(today, today))
      .catch((err) => console.error('[schedule]', err.message));
  }
});

// Control de la compu: sin contraseña configurada, ningún teléfono puede entrar.
attachRemote(server, { allowed: (req) => session !== null && session.read(req.headers.cookie) !== null });
