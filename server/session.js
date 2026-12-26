// Sesión propia en vez de HTTP Basic Auth: el iPhone no recuerda esa contraseña en
// las apps instaladas. Aquí se escribe una vez y queda una cookie firmada que se
// renueva con el uso. Cambiar APP_USER o APP_PASSWORD cierra todas las sesiones.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'mi_rutina';
const DAY = 86_400_000;
const LIFE = 400 * DAY; // lo máximo que aceptan los navegadores
const RENEW = 7 * DAY;
const MAX_FAILS = 10;
const FAIL_WINDOW = 15 * 60_000;

const hash = (s) => createHash('sha256').update(s).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));

export function createSession({ user, password, now = Date.now }) {
  const secret = hash(JSON.stringify(['mi-rutina', user, password]));
  const sign = (issued) => createHmac('sha256', secret).update(String(issued)).digest('base64url');
  const fails = new Map(); // ip → { count, since }

  /** Momento en que se emitió la cookie, o null si no sirve. */
  function read(header = '') {
    const raw = header
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${COOKIE}=`));
    const [issued, mac] = (raw?.slice(COOKIE.length + 1) ?? '').split('.');
    if (!/^\d+$/.test(issued ?? '') || !mac || !same(mac, sign(issued))) return null;
    const age = now() - Number(issued);
    return age >= 0 && age < LIFE ? Number(issued) : null;
  }

  function cookie(secure) {
    const issued = now();
    return `${COOKIE}=${issued}.${sign(issued)}; Path=/; Max-Age=${LIFE / 1000}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  }

  function blocked(ip) {
    const f = fails.get(ip);
    if (f && now() - f.since > FAIL_WINDOW) fails.delete(ip);
    return (fails.get(ip)?.count ?? 0) >= MAX_FAILS;
  }

  function login(ip, u, p) {
    // Se comparan los dos siempre, para no revelar cuál falló.
    const ok = [same(String(u ?? '').trim(), user), same(String(p ?? ''), password)].every(Boolean);
    if (ok) fails.delete(ip);
    else {
      if (fails.size > 5000) fails.clear();
      const f = fails.get(ip) ?? { count: 0, since: now() };
      fails.set(ip, { ...f, count: f.count + 1 });
    }
    return ok;
  }

  return { read, cookie, blocked, login, stale: (issued) => now() - issued > RENEW };
}

export const loginPage = (error = '') => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark">
<meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Mi Rutina">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<title>Mi Rutina</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:32px 24px;background:#000;color:#fff;font:16px/1.5 Poppins,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
form{width:100%;max-width:340px;display:grid;gap:14px}
img{width:88px;height:88px;border-radius:22px;margin:0 auto 6px;display:block}
h1{margin:0 0 14px;font-size:1.6rem;font-weight:600;text-align:center;line-height:1.2}
label{display:grid;gap:6px;font-size:.9rem;color:#cfcfd4}
input{font:inherit;font-size:1rem;color:#fff;background:#191919;border:1.5px solid #2c2c2f;border-radius:16px;min-height:54px;padding:8px 16px;width:100%}
input:focus{outline:0;border-color:transparent;background:linear-gradient(#191919,#191919) padding-box,linear-gradient(110deg,#86e6c4,#8cc8ff,#b79cff,#f9b5e2) border-box}
button{font:inherit;font-weight:600;font-size:1.05rem;min-height:58px;margin-top:8px;border:0;border-radius:999px;background:#fff;color:#0a0a0a;cursor:pointer}
button:active{filter:brightness(.82)}
p{margin:0;text-align:center;font-size:.92rem;color:#ff9a8f}
</style>
</head>
<body>
<form method="post" action="/login">
<img src="/icons/icon-192.png" alt="">
<h1>Mi Rutina</h1>
${error && `<p role="alert">${error}</p>`}
<label>Usuario<input name="user" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
<label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
<button>Entrar</button>
</form>
</body>
</html>`;
