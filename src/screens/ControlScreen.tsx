import { useState, type FormEvent } from 'react';
import { CloudOff, ScanQrCode } from 'lucide-react';
import { Ring, Seg } from '../components/ui';
import { AppsPanel } from '../components/control/AppsPanel';
import { MainPanel } from '../components/control/MainPanel';
import { Night } from '../components/control/Night';
import { Scanner } from '../components/control/Scanner';
import { ScreenPanel } from '../components/control/ScreenPanel';
import { isKey, prettyKey } from '../lib/remote';
import { pair, reconnect, unpair, useRemote, useRemoteConnection } from '../remoteStore';

type View = 'main' | 'apps' | 'screen';
const VIEWS: [View, string][] = [
  ['main', 'Control'],
  ['apps', 'Apps'],
  ['screen', 'Pantalla'],
];

export function ControlScreen() {
  const [night, setNight] = useState(false);
  return (
    <>
      <Remote onNight={() => setNight(true)} />
      {/* Aparte: al dormirse la compu se corta la conexión y esto debe seguir a la vista. */}
      {night && <Night onClose={() => setNight(false)} />}
    </>
  );
}

function Remote({ onNight }: { onNight: () => void }) {
  useRemoteConnection();
  const { paired, status, pc, error } = useRemote();
  const [view, setView] = useState<View>('main');
  if (!paired) return <PairForm />;
  if (!pc || status === 'away' || status === 'taken') return <Waiting status={status} error={error} />;

  return (
    <div className="stack">
      <Seg items={VIEWS} value={view} onChange={setView} label="Compu" />
      {status !== 'on' && (
        <p className="habits-sync" role="status">
          <CloudOff size={18} aria-hidden />
          <span className="grow">{error || 'Reconectando…'}</span>
        </p>
      )}
      {view === 'main' && <MainPanel pc={pc} onNight={onNight} />}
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
        ? ['Tu compu no está', 'Tiene que estar encendida, con tu sesión abierta y Control PC funcionando junto al reloj. Si la dejaste en espera, muévele el mouse. Si cambiaste la clave, desvincula y escanea de nuevo.']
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
  const [mode, setMode] = useState<'start' | 'scan' | 'type'>('start');
  const [key, setKey] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isKey(key)) pair(key);
  };
  const typing = mode === 'type';
  return (
    <form onSubmit={submit} className="link-form">
      <div className="ring-stage">
        <button type={typing ? 'submit' : 'button'} className="ring-btn" disabled={typing && !isKey(key)} onClick={typing ? undefined : () => setMode('scan')}>
          <Ring pulse={!typing || isKey(key)}>
            {typing ? (
              'Vincular'
            ) : (
              <>
                <ScanQrCode size={40} strokeWidth={1.7} aria-hidden />
                <span style={{ marginTop: 6 }}>Escanear</span>
              </>
            )}
          </Ring>
        </button>
      </div>
      <header className="center">
        <h1>Controla tu compu</h1>
        <p className="muted">{typing ? 'Escribe la clave que aparece debajo del código, en Control PC.' : 'Escanea el código que muestra Control PC en tu computadora. Se hace una sola vez.'}</p>
      </header>
      <div className="stack-sm" style={{ marginTop: 22 }}>
        {typing && (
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
        )}
        <button type="button" className="btn btn-quiet" onClick={() => setMode(typing ? 'scan' : 'type')}>
          {typing ? 'Mejor escanear' : 'Escribir la clave'}
        </button>
      </div>
      {mode === 'scan' && <Scanner onKey={pair} onType={() => setMode('type')} onClose={() => setMode((m) => (m === 'scan' ? 'start' : m))} />}
    </form>
  );
}
