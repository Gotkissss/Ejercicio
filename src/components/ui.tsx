import type { ReactNode } from 'react';
import { CircleAlert, Info, CircleCheck, Waves } from 'lucide-react';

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

type Tone = 'info' | 'warning' | 'success' | 'swim';
const ICONS = { info: Info, warning: CircleAlert, success: CircleCheck, swim: Waves };

export function Callout({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div className={`callout callout-${tone}`}>
      <Icon size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** Anillo de progreso circular (0..1) con contenido al centro. */
export function ProgressRing({ value, warn, children }: { value: number; warn?: boolean; children: ReactNode }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className={`ring ${warn ? 'warn' : ''}`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="ring-track" cx="50" cy="50" r={r} fill="none" strokeWidth="5" />
        <circle
          className="ring-bar"
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}
