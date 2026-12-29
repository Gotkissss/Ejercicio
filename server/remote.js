// Puente entre el teléfono y el programa Control PC. Solo pasa mensajes de un lado al
// otro: van cifrados con una clave que el servidor no conoce (ver src/lib/remote.ts).
// La compu entra con el canal, que se deriva de esa clave; el teléfono, además, con sesión.
import { WebSocketServer } from 'ws';

const PATH = /^\/remote\/(pc|phone)\/([0-9a-f]{32})$/;
const MAX_PC = 20;
const MAX_PC_PER_IP = 5;
const TAKEN = 4001; // otro teléfono (u otra compu) tomó el lugar
const BUSY = 8 << 20; // si el teléfono va lento, las imágenes se descartan antes de llenar la memoria

const ipOf = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim() || req.socket.remoteAddress;
const sameOrigin = (req) => {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
};

/** `allowed(req)` dice si quien abre el teléfono tiene sesión. */
export function attachRemote(server, { allowed, pingMs = 25_000 }) {
  const fromPc = new WebSocketServer({ noServer: true, maxPayload: 16 << 20, perMessageDeflate: false });
  const fromPhone = new WebSocketServer({ noServer: true, maxPayload: 64 << 10, perMessageDeflate: false });
  const rooms = new Map(); // canal → { pc, phone }

  const tell = (ws, msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));
  const refuse = (socket, status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);

  function join(ws, side, canal, ip) {
    const other = side === 'pc' ? 'phone' : 'pc';
    const room = rooms.get(canal) ?? {};
    rooms.set(canal, room);
    const before = room[side];
    room[side] = ws;
    before?.close(TAKEN);
    Object.assign(ws, { alive: true, ip });
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      const to = room[other];
      if (binary && room[side] === ws && to?.readyState === 1 && to.bufferedAmount < BUSY) to.send(data, { binary: true });
    });
    ws.on('close', () => {
      if (room[side] !== ws) return;
      delete room[side];
      tell(room[other], { [side]: false });
      if (!room[other]) rooms.delete(canal);
    });
    tell(room[other], { [side]: true });
    tell(ws, { [other]: Boolean(room[other]) });
  }

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const [, side, canal] = PATH.exec(req.url ?? '') ?? [];
    if (!side) return refuse(socket, '404 Not Found');
    const ip = ipOf(req);
    if (side === 'phone' && !(sameOrigin(req) && allowed(req))) return refuse(socket, '401 Unauthorized');
    if (side === 'pc' && !rooms.get(canal)?.pc) {
      const pcs = [...rooms.values()].filter((r) => r.pc);
      if (pcs.length >= MAX_PC || pcs.filter((r) => r.pc.ip === ip).length >= MAX_PC_PER_IP) return refuse(socket, '503 Service Unavailable');
    }
    const wss = side === 'pc' ? fromPc : fromPhone;
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, side, canal, ip));
  });

  const timer = setInterval(() => {
    for (const { pc, phone } of rooms.values()) {
      for (const ws of [pc, phone]) {
        if (!ws) continue;
        if (!ws.alive) ws.terminate();
        else {
          ws.alive = false;
          ws.ping();
        }
      }
    }
  }, pingMs);
  timer.unref();
  server.on('close', () => clearInterval(timer));
}
