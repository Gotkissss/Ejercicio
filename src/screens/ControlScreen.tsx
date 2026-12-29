import { useState, type FormEvent } from 'react';
import { CloudOff } from 'lucide-react';
import { Ring } from '../components/ui';
import { AppsPanel } from '../components/control/AppsPanel';
import { MainPanel } from '../components/control/MainPanel';
import { ScreenPanel } from '../components/control/ScreenPanel';
import { isKey, prettyKey } from '../lib/remote';
import { pair, reconnect, unpair, useRemote, useRemoteConnection } from '../remoteStore';

type View = 'main' | 'apps' | 'screen';
const VIEWS: { id: View; label: string }[] = [
  { id: 'main', label: 'Control' },
  { id: 'apps', label: 'Apps' },
  { id: 'screen', label: 'Pantalla' },
];

export function ControlScreen() {
  useRemoteConnection();
  const { paired, status, pc, error } = useRemote();
  const [view, setView] = useState<View>('main');
  if (!paired) return <PairForm />;
  if (!pc || status === 'away' || status === 'taken') return <Waiting status={status} error={error} />;

  return (
    <div className="stack">
      <div className="seg" role="tablist" aria-label="Control de la compu">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'active' : ''} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {status !== 'on' && (
        <p className="habits-sync" role="status">
          <CloudOff size={18} aria-hidden />
          <span className="grow">{error || 'Reconectando…'}</span>
        </p>
      )}
      {view === 'main' && <MainPanel pc={pc} />}
      {view === 'apps' && <AppsPanel pc={pc} />}
      {view === 'screen' && <ScreenPanel />}
    </div>
  );
}

const forget = () => confirm('¿Desvincular este teléfono? Para volver a usarlo tendrás que escribir la clave otra vez.') && unpair();

function Waiting({ status, error }: { status: string; error: string }) {
  const [title, hint] =
    status === 'taken'
      ? ['Abierto en otro teléfono', 'Solo uno puede controlar la compu a la vez.']
      : status === 'away'
        ? ['Tu compu no está', 'Tiene que estar encendida, con tu sesión abierta y Control PC funcionando junto al reloj. Si cambiaste la clave, vincúlala de nuevo.']
        : ['Conectando…', error];
  return (
    <>
      <div className="ring-stage">
        <button className="ring-btn" onClick={reconnect} aria-label="Volver a intentar">
          <Ring pulse={status !== 'taken'} tone={status === 'connecting' ? 'iris' : 'descanso'}>
            {status === 'taken' ? 'Usar aquí' : status === 'away' ? 'Esperando' : 'Conectando'}
          </Ring>
        </button>
      </div>
      <header className="center stack-sm" aria-live="polite">
        <h1>{title}</h1>
        <p className="muted">{hint}</p>
        <button className="btn btn-quiet" onClick={forget}>
          Desvincular
        </button>
      </header>
    </>
  );
}

function PairForm() {
  const [key, setKey] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isKey(key)) pair(key);
  };
  return (
    <form onSubmit={submit} className="link-form">
      <div className="ring-stage">
        <button className="ring-btn" disabled={!isKey(key)}>
          <Ring pulse={isKey(key)}>Vincular</Ring>
        </button>
      </div>
      <header className="center">
        <h1>Controla tu compu</h1>
        <p className="muted">Escribe la clave que aparece en Control PC, en tu computadora.</p>
      </header>
      <div className="stack-sm" style={{ marginTop: 22 }}>
        <input
          className="input num control-key"
          value={key}
          onChange={(e) => setKey(prettyKey(e.target.value))}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          aria-label="Clave de Control PC"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <p className="small muted center">¿No la ves? Haz doble clic en el ícono de Control PC, junto al reloj de Windows.</p>
      </div>
    </form>
  );
}
