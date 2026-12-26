import { useId, useState, type FormEvent } from 'react';
import { Pencil, Plus, RotateCcw } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { elapsed, nextGoal, restart, sayFor, spell, toInput, type Vice } from '../lib/vices';
import { newId, useStore } from '../store';
import { Ring } from './ui';

export function Vices() {
  const { data, update } = useStore();
  const now = useNow(true, 20_000);
  const [picked, setPicked] = useState<string | null>(null);
  const [form, setForm] = useState<'new' | 'edit' | null>(null);
  const { vices } = data;
  const vice = vices.find((v) => v.id === picked) ?? vices[0];
  const save = (fn: (list: Vice[]) => Vice[]) => update((d) => ({ ...d, vices: fn(d.vices) }));

  const onSave = (v: Vice) => {
    save((list) => (list.some((x) => x.id === v.id) ? list.map((x) => (x.id === v.id ? v : x)) : [...list, v]));
    setPicked(v.id);
    setForm(null);
  };

  if (form === 'new') {
    return <ViceForm vice={{ id: newId(), name: '', since: Date.now(), best: 0, resets: 0 }} onSave={onSave} onCancel={() => setForm(null)} />;
  }
  if (!vice) {
    return (
      <>
        <div className="ring-stage">
          <button className="ring-btn" onClick={() => setForm('new')} aria-label="Crear un contador">
            <Ring pulse>Empezar</Ring>
          </button>
        </div>
        <header className="center">
          <h1>¿Qué quieres dejar?</h1>
          <p className="muted">Crea un contador y mira crecer el tiempo que llevas sin eso.</p>
        </header>
      </>
    );
  }
  if (form === 'edit') {
    const remove = () => {
      if (!confirm(`¿Eliminar «${vice.name}» y su récord?`)) return;
      save((list) => list.filter((x) => x.id !== vice.id));
      setForm(null);
    };
    return <ViceForm vice={vice} onSave={onSave} onDelete={remove} onCancel={() => setForm(null)} />;
  }

  const onRestart = () => {
    const at = Date.now();
    if (confirm(`¿Reiniciar «${vice.name}»? Llevas ${sayFor(elapsed(vice, at))}. Tu récord se guarda.`)) save((list) => list.map((x) => (x.id === vice.id ? restart(x, at) : x)));
  };
  const pick = (id: string) => {
    setPicked(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <ViceDetail vice={vice} now={now} onEdit={() => setForm('edit')} onRestart={onRestart} />
      <section className="stack-sm" style={{ marginTop: 30 }}>
        {vices.length > 1 && (
          <>
            <h2>Tus contadores</h2>
            <ul className="cards">
              {vices.map((v) => (
                <li key={v.id}>
                  <button className="vice-row" aria-pressed={v.id === vice.id} onClick={() => pick(v.id)}>
                    <MiniRing value={nextGoal(elapsed(v, now)).progress} />
                    <h3 className="grow">{v.name}</h3>
                    <span className="muted num">{sayFor(elapsed(v, now))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button className="btn btn-block" onClick={() => setForm('new')}>
          <Plus size={20} aria-hidden /> Nuevo contador
        </button>
        <p className="small muted center">Se guardan solo en este teléfono.</p>
      </section>
    </>
  );
}

/** El aro avanza hacia la próxima meta. */
function ViceDetail({ vice, now, onEdit, onRestart }: { vice: Vice; now: number; onEdit: () => void; onRestart: () => void }) {
  const ms = elapsed(vice, now);
  const { value, unit, rest } = spell(ms);
  const goal = nextGoal(ms);
  return (
    <div>
      <div className="ring-stage vice-ring">
        <Ring pulse value={Math.max(0.01, goal.progress)}>
          <strong className="vice-num num">{value}</strong>
          <span className="vice-unit">{unit}</span>
          {rest && <span className="small muted">{rest}</span>}
        </Ring>
      </div>
      <header className="center" style={{ marginBottom: 22 }}>
        <h1>{vice.name}</h1>
        <p className="muted">Próxima meta: {goal.days === 1 ? '1 día' : `${goal.days} días`}</p>
      </header>
      <dl className="facts">
        <div>
          <dt>Récord</dt>
          <dd>{shortFor(Math.max(vice.best, ms))}</dd>
        </div>
        <div>
          <dt>Desde</dt>
          <dd>{new Date(vice.since).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '')}</dd>
        </div>
        <div>
          <dt>Reinicios</dt>
          <dd>{vice.resets}</dd>
        </div>
      </dl>
      <div className="row vice-actions" style={{ marginTop: 10 }}>
        <button className="btn grow" onClick={onRestart}>
          <RotateCcw size={19} aria-hidden /> Reiniciar
        </button>
        <button className="btn-round" onClick={onEdit} aria-label={`Editar ${vice.name}`}>
          <Pencil size={19} />
        </button>
      </div>
    </div>
  );
}

/** "15 días", "6 h" o "20 min": cabe en un tercio de la pantalla. */
const shortFor = (ms: number) => sayFor(ms).replace(/horas?/, 'h').replace(/minutos?/, 'min');

function MiniRing({ value }: { value: number }) {
  const id = useId();
  const c = 2 * Math.PI * 17;
  return (
    <svg className="mini-ring" viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id={id} x1="1" y1="0" x2="0" y2="1">
          {[1, 2, 3, 4].map((n) => (
            <stop key={n} offset={(n - 1) / 3} style={{ stopColor: `var(--r${n})` }} />
          ))}
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="17" stroke="#333337" />
      <circle cx="20" cy="20" r="17" stroke={`url(#${id})`} strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0.02, value))} transform="rotate(-90 20 20)" />
    </svg>
  );
}

function ViceForm({ vice, onSave, onDelete, onCancel }: { vice: Vice; onSave: (v: Vice) => void; onDelete?: () => void; onCancel: () => void }) {
  const [name, setName] = useState(vice.name);
  const [since, setSince] = useState(toInput(vice.since));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ts = new Date(since).getTime();
    if (!name.trim() || !Number.isFinite(ts)) return;
    // Sin cambiar la fecha se conserva el segundo exacto; nunca en el futuro.
    onSave({ ...vice, name: name.trim(), since: since === toInput(vice.since) ? vice.since : Math.min(ts, Date.now()) });
  };
  return (
    <form className="stack-sm vice-form" onSubmit={submit}>
      <h1>{onDelete ? 'Editar contador' : 'Nuevo contador'}</h1>
      <label>
        ¿Qué quieres dejar?
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alcohol, cigarro, redes…" maxLength={40} required autoFocus={!vice.name} />
      </label>
      <label>
        Llevas sin eso desde
        <input className="input" type="datetime-local" value={since} max={toInput(Date.now())} onChange={(e) => setSince(e.target.value)} required />
      </label>
      <button className="btn btn-white btn-big" disabled={!name.trim()} style={{ marginTop: 10 }}>
        {onDelete ? 'Guardar' : 'Empezar'}
      </button>
      <button type="button" className="btn" onClick={onCancel}>
        Cancelar
      </button>
      {onDelete && (
        <button type="button" className="btn btn-quiet vice-delete" onClick={onDelete}>
          Eliminar contador
        </button>
      )}
    </form>
  );
}
