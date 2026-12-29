import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent } from 'react';
import { Camera, MonitorUp, X, ZoomIn } from 'lucide-react';
import { ask, send, useRemote } from '../../remoteStore';
import { run } from './tools';

/** Dónde está el mouse: pantalla y fracción de su ancho y alto. */
interface Cursor {
  screen: number;
  x: number;
  y: number;
}
interface Shot {
  w: number;
  h: number;
  screens: number;
  /** Falta si Control PC es de una versión anterior. */
  cur?: Cursor;
}
const toBlob = (extra: Uint8Array<ArrayBuffer>) => new Blob([extra], { type: 'image/jpeg' });

export function ScreenPanel() {
  const { status } = useRemote();
  const [screen, setScreen] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [live, setLive] = useState<(Shot & { url: string }) | null>(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [taking, setTaking] = useState(false);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const moved = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  // El touchpad responde con la posición al instante; la imagen llega después.
  const onMove = (c: Cursor) => {
    moved.current = Date.now();
    setCursor(c);
    setScreen(c.screen); // si pasa al otro monitor, la imagen lo sigue
    const b = box.current;
    if (b) b.scrollTo(c.x * b.scrollWidth - b.clientWidth / 2, c.y * b.scrollHeight - b.clientHeight / 2);
  };

  // Una imagen detrás de otra: la siguiente se pide cuando llega la anterior, así no se atrasa.
  useEffect(() => {
    if (status !== 'on' || photo) return;
    let on = true;
    let timer = 0;
    let url = '';
    const next = async () => {
      let pause = 250;
      try {
        const { data, extra } = await ask<Shot>('shot', { screen, w: zoom > 1 ? 1600 : 1000, q: 50 });
        if (!on) return;
        const old = url;
        url = URL.createObjectURL(toBlob(extra));
        setLive({ ...data, url });
        const moving = Date.now() - moved.current < 1500;
        if (data.cur && !moving) setCursor(data.cur);
        if (moving) pause = 60;
        setError('');
        if (old) window.setTimeout(() => URL.revokeObjectURL(old), 1000);
      } catch (e) {
        if (!on) return;
        setError((e as Error).message);
        pause = 3000;
      }
      timer = window.setTimeout(next, pause);
    };
    void next();
    return () => {
      on = false;
      window.clearTimeout(timer);
      if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }, [status, screen, zoom, photo]);

  const capture = async () => {
    setTaking(true);
    try {
      const { extra } = await ask<Shot>('shot', { screen, w: 0, q: 92 }, 25_000);
      const stamp = new Date().toLocaleString('sv').replace(/[: ]/g, '-');
      setPhoto(new File([toBlob(extra)], `pantalla-${stamp}.jpg`, { type: 'image/jpeg' }));
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setTaking(false);
    }
  };

  return (
    <>
      <section className="stack-sm">
        <div ref={box} className="pc-screen" style={{ aspectRatio: live ? `${live.w} / ${live.h}` : '16 / 9' }}>
          {live ? <TapImage url={live.url} zoom={zoom} screen={screen} cursor={cursor} /> : <p className="muted">{error || 'Cargando la pantalla…'}</p>}
        </div>
        {live && error && (
          <p className="small muted center" role="status">
            {error}
          </p>
        )}
        <div className="pc-tools">
          <button className="btn grow" onClick={() => void capture()} disabled={taking}>
            <Camera size={19} aria-hidden />
            {taking ? 'Capturando…' : 'Captura'}
          </button>
          <button className="btn" onClick={() => setZoom(zoom === 3 ? 1 : zoom + 1)} aria-label={`Acercar, ahora ${zoom}×`}>
            <ZoomIn size={19} aria-hidden />
            <span className="num">{zoom}×</span>
          </button>
          {live && live.screens > 1 && (
            <button className="btn" onClick={() => setScreen((screen + 1) % live.screens)} aria-label="Cambiar de pantalla">
              <MonitorUp size={19} aria-hidden />
              <span className="num">{screen + 1}</span>
            </button>
          )}
        </div>
        <p className="small muted center">Toca la imagen para hacer clic ahí. Mantén presionado para clic derecho.</p>
      </section>
      <Touchpad onMove={onMove} />
      <Keyboard />
      {photo && <Photo file={photo} onClose={() => setPhoto(null)} />}
    </>
  );
}

/** Pantalla en vivo: tocar hace clic en ese punto; con zoom se arrastra para moverse. */
function TapImage({ url, zoom, screen, cursor }: { url: string; zoom: number; screen: number; cursor: Cursor | null }) {
  const held = useRef(0);
  const long = useRef(false);
  const at = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { screen, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const down = (e: PointerEvent<HTMLImageElement>) => {
    const spot = at(e);
    long.current = false;
    held.current = window.setTimeout(() => {
      long.current = true;
      send('tap', { ...spot, b: 'right', n: 1 });
    }, 550);
  };
  const stop = () => window.clearTimeout(held.current);
  const click = (e: MouseEvent<HTMLImageElement>) => {
    stop();
    if (!long.current) send('tap', { ...at(e), b: 'left', n: 1 });
  };
  return (
    <div className="pc-view" style={{ width: `${zoom * 100}%` }}>
      <img
        src={url}
        alt="Pantalla de tu compu"
        draggable={false}
        onPointerDown={down}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
        onClick={click}
        onContextMenu={(e) => e.preventDefault()}
      />
      {cursor?.screen === screen && (
        <svg className="pc-cursor" style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }} viewBox="0 0 24 34" aria-hidden>
          <path d="M1.5 1.5v25l6.2-5.6 4 9.6 4.6-1.9-4-9.5h8.4z" />
        </svg>
      )}
    </div>
  );
}

/** Un dedo mueve, tocar hace clic, dos dedos desplazan, tocar con dos es clic derecho; tocar y arrastrar mantiene el clic. */
function Touchpad({ onMove }: { onMove: (c: Cursor) => void }) {
  const s = useRef({ points: new Map<number, { x: number; y: number }>(), dx: 0, dy: 0, wheel: 0, moved: 0, most: 0, start: 0, tapped: 0, drag: false, timer: 0 });
  const [drag, setDrag] = useState(false);

  const flush = () => {
    const t = s.current;
    t.timer = 0;
    const [x, y, d] = [Math.trunc(t.dx), Math.trunc(t.dy), Math.trunc(t.wheel)];
    if (x || y) ask<Cursor | null>('move', { x, y }, 3000).then(({ data }) => data && onMove(data), () => {});
    if (d) send('scroll', { d });
    t.dx -= x;
    t.dy -= y;
    t.wheel -= d;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const t = s.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!t.points.size) {
      Object.assign(t, { moved: 0, most: 0, start: e.timeStamp });
      if (e.timeStamp - t.tapped < 280) {
        t.drag = true;
        setDrag(true);
        send('hold', { on: true });
      }
    }
    t.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    t.most = Math.max(t.most, t.points.size);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const t = s.current;
    const p = t.points.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    p.x = e.clientX;
    p.y = e.clientY;
    t.moved += Math.hypot(dx, dy);
    if (t.moved < 5) return;
    if (t.points.size > 1) t.wheel += dy * 3;
    else {
      // Despacio es preciso; rápido cruza la pantalla.
      const speed = 1.4 + Math.min(2.6, Math.hypot(dx, dy) / 7);
      t.dx += dx * speed;
      t.dy += dy * speed;
    }
    if (!t.timer) t.timer = window.setTimeout(flush, 30);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const t = s.current;
    if (!t.points.delete(e.pointerId) || t.points.size) return;
    window.clearTimeout(t.timer);
    flush();
    const tap = e.type === 'pointerup' && t.moved < 8 && e.timeStamp - t.start < 280;
    t.tapped = 0;
    if (t.drag) {
      t.drag = false;
      setDrag(false);
      send('hold', { on: false });
      if (tap) send('click', { b: 'left', n: 1 }); // dos toques seguidos: doble clic
    } else if (tap) {
      send('click', { b: t.most > 1 ? 'right' : 'left', n: 1 });
      if (t.most === 1) t.tapped = e.timeStamp;
    }
  };
  // Si la pantalla se cierra a medio arrastre, el botón no puede quedar presionado en la compu.
  useEffect(() => {
    const t = s.current;
    return () => {
      window.clearTimeout(t.timer);
      if (t.drag) send('hold', { on: false });
    };
  }, []);

  return (
    <section className="stack-sm">
      <h2>Mouse</h2>
      <div className={`touchpad ${drag ? 'is-drag' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} role="application" aria-label="Touchpad">
        <span className="small muted">Un dedo mueve · dos desplazan</span>
      </div>
      <div className="pc-tools">
        <button className="btn grow" onClick={() => send('click', { b: 'left', n: 1 })}>
          Clic
        </button>
        <button className="btn grow" onClick={() => send('click', { b: 'right', n: 1 })}>
          Clic derecho
        </button>
      </div>
    </section>
  );
}

const KEYS: [label: string, key: string][] = [
  ['Esc', 'esc'],
  ['Enter', 'enter'],
  ['Espacio', 'space'],
  ['Borrar', 'back'],
  ['←', 'left'],
  ['↑', 'up'],
  ['↓', 'down'],
  ['→', 'right'],
  ['Tab', 'tab'],
  ['Pantalla completa', 'f'],
  ['F11', 'f11'],
  ['Cambiar ventana', 'alt+tab'],
  ['Escritorio', 'win+d'],
  ['Cerrar pestaña', 'ctrl+w'],
];

function Keyboard() {
  const [text, setText] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text) return send('key', { k: 'enter' });
    if (await run('text', { s: text })) setText('');
  };
  return (
    <section className="stack-sm">
      <h2>Teclado</h2>
      <form className="pc-type" onSubmit={submit}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Escribir en la compu" aria-label="Texto para escribir en la compu" enterKeyHint="send" autoCapitalize="none" autoCorrect="off" autoComplete="off" />
        <button className="btn btn-white">{text ? 'Escribir' : 'Enter'}</button>
      </form>
      <div className="pc-keys">
        {KEYS.map(([label, k]) => (
          <button key={k} className="btn" onClick={() => send('key', { k })}>
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Captura en tamaño real, lista para guardar en Fotos o compartir. */
function Photo({ file, onClose }: { file: File; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const save = async () => {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {}); // cerrar el menú no es un error
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
  };
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} aria-label="Captura de pantalla">
      <button className="btn-round sheet-x" onClick={onClose} aria-label="Cerrar">
        <X size={22} aria-hidden />
      </button>
      <div className="sheet-in">
        <h1>Captura</h1>
        {url && <img className="pc-photo" src={url} alt="Captura de tu compu" />}
        <button className="btn btn-white btn-big" onClick={() => void save()}>
          Guardar o compartir
        </button>
        <p className="small muted center">En el iPhone, elige «Guardar imagen» para dejarla en Fotos.</p>
      </div>
    </dialog>
  );
}
