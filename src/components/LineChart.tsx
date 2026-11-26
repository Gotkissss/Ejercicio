interface Point {
  label: string;
  value: number;
}

/** Gráfica de línea simple en SVG (sin librerías), con cuadrícula y área. */
export function LineChart({ points, format, color = 'var(--primary)' }: { points: Point[]; format: (v: number) => string; color?: string }) {
  if (points.length === 0) return <p className="small muted">Sin datos todavía.</p>;
  const W = 320;
  const H = 160;
  const padL = 4;
  const padR = 4;
  const padT = 12;
  const padB = 22;
  const values = points.map((p) => p.value);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (lo === hi) {
    lo = lo * 0.9;
    hi = hi * 1.1 || 1;
  }
  const span = hi - lo;
  lo -= span * 0.1;
  hi += span * 0.1;
  const x = (i: number) => (points.length === 1 ? W / 2 : padL + (i * (W - padL - padR)) / (points.length - 1));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1).toFixed(1)},${H - padB} L${x(0).toFixed(1)},${H - padB} Z`;
  const last = points[points.length - 1];
  const best = Math.max(...values);
  const first = points[0];
  const delta = last.value - first.value;

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <span className="kpi-value" style={{ fontSize: '1.2rem' }}>
          {format(last.value)}
        </span>
        <span className="small muted num">
          Máx. {format(best)}
          {points.length > 1 && (
            <span style={{ color: delta > 0 ? 'var(--success)' : delta < 0 ? 'var(--danger)' : 'var(--muted)', marginLeft: 8 }}>
              {delta > 0 ? '▲' : delta < 0 ? '▼' : '='} {format(Math.abs(delta))}
            </span>
          )}
        </span>
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Último: ${format(last.value)}, máximo: ${format(best)}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const gy = padT + f * (H - padT - padB);
          return <line key={f} x1={padL} x2={W - padR} y1={gy} y2={gy} className="chart-grid" strokeDasharray={f === 1 ? undefined : '2 4'} />;
        })}
        {points.length > 1 && <path d={area} fill={color} className="chart-area" />}
        <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 4.5 : 3} fill={i === points.length - 1 ? color : 'var(--surface)'} stroke={color} strokeWidth="2">
            <title>{`${p.label}: ${format(p.value)}`}</title>
          </circle>
        ))}
        <text x={padL} y={H - 6} className="chart-label">
          {first.label}
        </text>
        {points.length > 1 && (
          <text x={W - padR} y={H - 6} className="chart-label" textAnchor="end">
            {last.label}
          </text>
        )}
      </svg>
    </div>
  );
}
