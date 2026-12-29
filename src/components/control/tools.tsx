import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { AppWindow } from 'lucide-react';
import { ask } from '../../remoteStore';

/** Ejecuta una orden y muestra el error si la compu no pudo. */
export const run = (t: string, args: object = {}) => ask(t, args).then(() => true, (e: Error) => (alert(e.message), false));

/** Deslizador que sigue al dedo: mientras se mueve manda el dedo, no la compu. */
export function Slider({ value, label, onSlide, max = 100, disabled }: { value: number; label: string; onSlide: (v: number) => void; max?: number; disabled?: boolean }) {
  const [held, setHeld] = useState<number | null>(null);
  const last = useRef({ at: 0, timer: 0, free: 0 });
  const shown = held ?? value;
  useEffect(() => {
    const l = last.current;
    return () => window.clearTimeout(l.free);
  }, []);
  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    const l = last.current;
    setHeld(v);
    window.clearTimeout(l.free);
    l.free = window.setTimeout(() => setHeld(null), 1200);
    // Unas 15 veces por segundo, y siempre el último valor.
    window.clearTimeout(l.timer);
    const go = () => {
      l.at = Date.now();
      onSlide(v);
    };
    if (Date.now() - l.at > 65) go();
    else l.timer = window.setTimeout(go, 65);
  };
  return <input type="range" className="slider" min={0} max={max} value={shown} disabled={disabled} onChange={change} aria-label={label} style={{ '--v': `${(shown / (max || 1)) * 100}%` } as React.CSSProperties} />;
}

// ---- Íconos: se piden de a varios y se guardan mientras la app está abierta ----
const icons = new Map<string, string>();
const queue = new Set<string>();
const subs = new Set<() => void>();
let busy = false;

async function loadIcons() {
  if (busy) return;
  busy = true;
  try {
    while (queue.size) {
      const keys = [...queue].slice(0, 24);
      const { data } = await ask<Record<string, string>>('icons', { keys }, 20_000);
      for (const k of keys) {
        queue.delete(k);
        icons.set(k, data[k] ? `data:image/png;base64,${data[k]}` : '');
      }
      subs.forEach((fn) => fn());
    }
  } catch {
    queue.clear(); // sin conexión: se vuelven a pedir al mostrarse otra vez
  } finally {
    busy = false;
  }
}

/** `id`: "p:proceso" para lo abierto, "a:id" para lo instalado. Se pide solo al verse. */
export function AppIcon({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const src = useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    () => icons.get(id),
  );
  useEffect(() => {
    if (icons.has(id) || !ref.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        queue.add(id);
        window.setTimeout(loadIcons, 40);
      },
      { rootMargin: '200px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [id]);
  return (
    <span className="app-icon" ref={ref} aria-hidden>
      {src ? <img src={src} alt="" width={32} height={32} /> : <AppWindow size={22} />}
    </span>
  );
}
