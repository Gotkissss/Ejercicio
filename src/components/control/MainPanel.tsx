import { useState } from 'react';
import { ChevronRight, Lock, Moon, MoonStar, Pause, Play, Power, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX, type LucideIcon } from 'lucide-react';
import { useNow } from '../../hooks/useNow';
import type { PcState } from '../../lib/remote';
import { formatClock } from '../../lib/timer';
import { patchPc, send, unpair, useRemote } from '../../remoteStore';
import { Ring } from '../ui';
import { AppIcon, run, Slider } from './tools';

export function MainPanel({ pc, onNight }: { pc: PcState; onNight: () => void }) {
  const setVol = (v: number) => {
    patchPc({ vol: v, mute: v > 0 ? false : pc.mute });
    send('vol', { v });
  };
  const toggleMute = () => {
    patchPc({ mute: !pc.mute });
    send('mute', { on: !pc.mute });
  };
  return (
    <>
      <div>
        <div className="ring-stage vice-ring">
          <button className="ring-btn" onClick={toggleMute} disabled={!pc.audio} aria-label={pc.mute ? 'Activar el sonido' : `Silenciar, volumen ${pc.vol}`}>
            <Ring value={pc.mute ? 0 : pc.vol / 100}>
              {pc.mute || !pc.audio ? <VolumeX size={52} strokeWidth={1.8} aria-hidden /> : <strong className="vice-num num">{pc.vol}</strong>}
              <span className="small muted" style={{ marginTop: 6 }}>
                {!pc.audio ? 'Sin audio' : pc.mute ? 'En silencio' : 'Silenciar'}
              </span>
            </Ring>
          </button>
        </div>
        <Slider value={pc.vol} label="Volumen de la compu" onSlide={setVol} disabled={!pc.audio} />
      </div>
      <NowPlaying pc={pc} />
      <button className="night-card" onClick={onNight}>
        <MoonStar size={26} strokeWidth={1.8} aria-hidden />
        <span className="grow">
          <h3>Irme a dormir</h3>
          <span className="small muted">Cierra todo y deja lista la alarma</span>
        </span>
        <ChevronRight size={20} aria-hidden />
      </button>
      {pc.apps.length > 0 && <Mixer pc={pc} />}
      <PowerButtons name={pc.pc} />
    </>
  );
}

function NowPlaying({ pc }: { pc: PcState }) {
  const { at } = useRemote();
  const m = pc.media;
  const now = useNow(Boolean(m?.playing), 1000);
  if (!m) {
    return (
      <section className="card media">
        <p className="muted center">No hay nada sonando.</p>
        <div className="media-keys">
          <button className="btn-round main" onClick={() => send('key', { k: 'space' })} aria-label="Barra espaciadora: pausar o reanudar">
            <Play size={26} fill="currentColor" aria-hidden />
          </button>
        </div>
        <p className="small muted center">Este botón presiona la barra espaciadora en la ventana que esté al frente.</p>
      </section>
    );
  }
  const pos = Math.min(m.dur || Infinity, pc.pos + (m.playing ? Math.max(0, now - at) / 1000 : 0));
  const seek = (v: number) => {
    patchPc({ pos: v });
    send('media', { a: 'to', v });
  };
  const toggle = () => {
    patchPc({ media: { ...m, playing: !m.playing }, pos });
    void run('media', { a: 'toggle' });
  };
  return (
    <section className="card media" aria-label="Lo que está sonando">
      <div className="center">
        <h2 className="media-title">{m.title || 'Reproduciendo'}</h2>
        {m.artist && <p className="muted">{m.artist}</p>}
      </div>
      {m.dur > 0 && (
        <div>
          <Slider value={Math.round(pos)} max={m.dur} label="Avance" onSlide={seek} disabled={!m.seek} />
          <div className="media-time small muted num">
            <span>{formatClock(pos * 1000)}</span>
            <span>{formatClock(m.dur * 1000)}</span>
          </div>
        </div>
      )}
      <div className="media-keys">
        <button className="btn-round" onClick={() => void run('media', { a: 'prev' })} disabled={!m.prev} aria-label="Anterior">
          <SkipBack size={22} fill="currentColor" aria-hidden />
        </button>
        {m.seek && (
          <button className="btn-round num" onClick={() => seek(Math.max(0, pos - 10))} aria-label="Retroceder 10 segundos">
            −10
          </button>
        )}
        <button className="btn-round main" onClick={toggle} aria-label={m.playing ? 'Pausar' : 'Reanudar'}>
          {m.playing ? <Pause size={28} fill="currentColor" aria-hidden /> : <Play size={28} fill="currentColor" aria-hidden />}
        </button>
        {m.seek && (
          <button className="btn-round num" onClick={() => seek(Math.min(m.dur, pos + 10))} aria-label="Adelantar 10 segundos">
            +10
          </button>
        )}
        <button className="btn-round" onClick={() => void run('media', { a: 'next' })} disabled={!m.next} aria-label="Siguiente">
          <SkipForward size={22} fill="currentColor" aria-hidden />
        </button>
      </div>
    </section>
  );
}

function Mixer({ pc }: { pc: PcState }) {
  const change = (app: string, patch: { vol?: number; mute?: boolean }) => {
    patchPc({ apps: pc.apps.map((a) => (a.app === app ? { ...a, ...patch } : a)) });
    send('appvol', { app, ...(patch.vol !== undefined && { v: patch.vol }), ...(patch.mute !== undefined && { on: patch.mute }) });
  };
  return (
    <section className="stack-sm">
      <h2>Volumen por aplicación</h2>
      <ul className="cards">
        {pc.apps.map((a) => (
          <li key={a.app} className="pc-row">
            <AppIcon id={`p:${a.app}`} />
            <div className="grow">
              <h3>{a.name}</h3>
              <Slider value={a.vol} label={`Volumen de ${a.name}`} onSlide={(vol) => change(a.app, { vol })} />
            </div>
            <button className="btn-round" onClick={() => change(a.app, { mute: !a.mute })} aria-pressed={a.mute} aria-label={`Silenciar ${a.name}`}>
              {a.mute ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const POWER: { a: string; label: string; icon: LucideIcon; ask?: string }[] = [
  { a: 'lock', label: 'Bloquear', icon: Lock, ask: '¿Bloquear la compu? Hasta que la desbloquees ahí no podrás usar el mouse, el teclado ni ver la pantalla desde aquí.' },
  { a: 'sleep', label: 'Dejar en espera', icon: Moon, ask: '¿Dejar la compu en espera? Se apaga la pantalla y no podrás despertarla desde aquí. No cierra nada.' },
  { a: 'restart', label: 'Reiniciar', icon: RotateCcw, ask: '¿Reiniciar la compu en 30 segundos? Guarda lo que tengas abierto.' },
  { a: 'shutdown', label: 'Apagar', icon: Power, ask: '¿Apagar la compu en 30 segundos? No podrás encenderla desde aquí.' },
];

function PowerButtons({ name }: { name: string }) {
  const [leaving, setLeaving] = useState(false);
  const press = async (p: (typeof POWER)[number]) => {
    if (p.ask && !confirm(p.ask)) return;
    if ((await run('power', { a: p.a })) && (p.a === 'shutdown' || p.a === 'restart')) {
      setLeaving(true);
      window.setTimeout(() => setLeaving(false), 30_000);
    }
  };
  const cancel = async () => {
    if (await run('power', { a: 'cancel' })) setLeaving(false);
  };
  return (
    <section className="stack-sm">
      <h2>{name}</h2>
      {leaving && (
        <button className="btn btn-white btn-block" onClick={cancel}>
          Cancelar: se apaga en 30 segundos
        </button>
      )}
      <div className="group">
        {POWER.map((p) => (
          <button key={p.a} className={`setting ${p.a === 'shutdown' ? 'danger' : ''}`} onClick={() => void press(p)}>
            <p.icon size={20} aria-hidden />
            <span className="grow setting-title">{p.label}</span>
          </button>
        ))}
      </div>
      <button className="btn btn-quiet" onClick={() => confirm('¿Desvincular este teléfono?') && unpair()}>
        Desvincular este teléfono
      </button>
    </section>
  );
}
