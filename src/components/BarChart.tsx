import { useState } from 'react';

interface Point {
  label: string;
  value: number;
}

const MAX_BARS = 8;

/** Barras por sesión (las últimas 8), desde cero. Toca una para ver su valor. */
export function BarChart({ title, points, format }: { title: string; points: Point[]; format: (v: number) => string }) {
  const shown = points.slice(-MAX_BARS);
  const [picked, setPicked] = useState<number | null>(null);
  if (shown.length === 0) return null;
  const sel = picked !== null && picked < shown.length ? picked : shown.length - 1;
  const max = Math.max(...shown.map((p) => p.value)) || 1;
  const first = points[0];
  const last = points[points.length - 1];
  const delta = last.value - first.value;

  return (
    <div className="bars-card">
      <h3>{title}</h3>
      <p className="small muted">
        {points.length < 2 ? 'Tu primera sesión' : delta === 0 ? `Igual que el ${first.label}` : `${delta > 0 ? '+' : '−'}${format(Math.abs(delta))} desde el ${first.label}`}
      </p>
      <div className="bars">
        {shown.map((p, i) => (
          <button key={i} className="bar" aria-pressed={i === sel} aria-label={`${p.label}: ${format(p.value)}`} onClick={() => setPicked(i)}>
            <span className="bar-track">
              {i === sel && <span className={`bar-bubble ${i === 0 ? 'at-start' : i === shown.length - 1 && i > 0 ? 'at-end' : ''}`}>{format(p.value)}</span>}
              <span className="bar-fill" style={{ height: `${(p.value / max) * 100}%` }} />
            </span>
            <span className="bar-label">{p.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
