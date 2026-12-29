import { useId, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, Waves } from 'lucide-react';
import { formatClock } from '../lib/timer';

/** Interruptor accesible (role="switch"). */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />;
}

/** Fila de ajuste con interruptor. Toda la fila es tocable. */
export function SwitchRow({ title, hint, checked, onChange }: { title: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting" onClick={() => onChange(!checked)} role="presentation">
      <span className="grow">
        <span className="setting-title">{title}</span>
        {hint && <span className="setting-hint">{hint}</span>}
      </span>
      <span onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onChange={onChange} label={title} />
      </span>
    </div>
  );
}

/** Pestañas dentro de una sección. `mini` es el segundo nivel. */
export function Seg<T extends string>({ items, value, onChange, label, mini }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string; mini?: boolean }) {
  return (
    <div className={`seg ${mini ? 'seg-mini' : ''}`} role="group" aria-label={label}>
      {items.map(([v, text]) => (
        <button key={v} className={value === v ? 'active' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

type Tone = 'info' | 'warning' | 'success' | 'swim';
const ICONS = { info: Info, warning: CircleAlert, success: CircleCheck, swim: Waves };

export function Callout({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div className={`callout callout-${tone}`}>
      <Icon size={20} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export type RingTone = 'iris' | 'warn' | 'suave' | 'moderado' | 'fuerte' | 'máximo' | 'técnica' | 'descanso' | 'fuera';

/**
 * Aro de luz: una línea fina iridiscente con dos halos difusos alrededor.
 * Es el botón de empezar y también el temporizador (`value` = parte que queda, 0..1).
 */
export function Ring({ value = 1, tone = 'iris', pulse, children }: { value?: number; tone?: RingTone; pulse?: boolean; children: ReactNode }) {
  const id = useId();
  const r = 97;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className={`ring tone-${tone} ${pulse ? 'pulse' : ''}`}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="170" y1="30" x2="30" y2="170">
            {[1, 2, 3, 4].map((n) => (
              <stop key={n} offset={(n - 1) / 3} style={{ stopColor: `var(--r${n})` }} />
            ))}
          </linearGradient>
        </defs>
        <circle className="ring-track" cx="100" cy="100" r={r} />
        {v > 0 && <circle className="ring-line" cx="100" cy="100" r={r} stroke={`url(#${id})`} strokeDasharray={c} strokeDashoffset={c * (1 - v)} transform="rotate(-90 100 100)" />}
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  );
}

/** Reloj con dígitos de ancho fijo, para que no brinque al cambiar. */
export function Clock({ ms, paused }: { ms: number; paused?: boolean }) {
  const text = formatClock(ms);
  return (
    <span className={`clock ${text.length > 4 ? 'clock-long' : ''} ${paused ? 'paused' : ''}`} role="timer" aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} className={ch === ':' ? 'colon' : 'digit'} aria-hidden>
          {ch}
        </span>
      ))}
    </span>
  );
}
