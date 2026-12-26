import { useEffect, useMemo, useRef, useState } from 'react';
import { SWIM_DEFINITIONS, SWIM_FIXED_NOTE, SWIM_SESSIONS } from '../data/routine';
import { newId, useStore } from '../store';
import { useNow } from '../hooks/useNow';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  advanceSwim,
  applyBelt,
  expandSwim,
  gotoSwimStep,
  startSwim,
  swimRemainingTotalMs,
  toggleSwimPause,
  totalSwimSec,
  type SwimPlayer,
} from '../lib/swim';
import { formatClock, formatElapsed, progress, remainingMs } from '../lib/timer';
import type { ActiveSwim, SwimLog } from '../lib/types';
import { localDate } from '../lib/units';
import { cue, unlockAudio } from '../lib/feedback';
import { SwimVideos } from '../components/VideoButtons';
import { Callout, Clock, Ring, SwitchRow } from '../components/ui';
import { Check, ChevronLeft, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';

/** `start`: arranca de inmediato, sin pasar por Opciones. */
export function SwimScreen({ sessionId, start: startNow, onExit }: { sessionId: string; start: boolean; onExit: () => void }) {
  const { data, update } = useStore();
  const session = SWIM_SESSIONS[sessionId];
  const steps = useMemo(() => (session ? expandSwim(session) : []), [session]);
  const active = data.activeSwim?.sessionId === sessionId && !data.activeSwim.finished ? data.activeSwim : null;
  const belt = data.settings.swimBelt;
  const [done, setDone] = useState<SwimLog | null>(null);
  const now = useNow(Boolean(active), 200);
  useWakeLock(true);

  const player: SwimPlayer | null = active ? { index: active.index, countdown: active.countdown, finished: active.finished } : null;

  const begin = () => {
    unlockAudio();
    const t = Date.now();
    const p = startSwim(steps, t);
    update((d) => ({
      ...d,
      activeSwim: { sessionId, startedAt: t, date: localDate(t), index: p.index, countdown: p.countdown, finished: false },
    }));
  };
  const [start, setStart] = useState(startNow && !active);
  useEffect(() => {
    if (!start || !session) return;
    setStart(false);
    begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setPlayer = (p: SwimPlayer) =>
    update((d) => (d.activeSwim ? { ...d, activeSwim: { ...d.activeSwim, index: p.index, countdown: p.countdown, finished: p.finished } } : d));

  const save = (a: ActiveSwim, completedSteps: number) => {
    const log: SwimLog = {
      id: newId(),
      type: 'swim',
      sessionId,
      date: a.date,
      startedAt: a.startedAt,
      endedAt: Date.now(),
      completedSteps,
      totalSteps: steps.length,
      belt,
    };
    update((d) => ({ ...d, swims: [...d.swims, log], activeSwim: null }));
    setDone(log);
  };

  // Avance automático + beeps. Calculado con timestamps: si la pantalla se apagó,
  // al volver se ponen al día todos los tramos que ya pasaron.
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (!active || !player) return;
    const { player: next, changes } = advanceSwim(steps, player, now);
    if (changes > 0) {
      lastTick.current = null;
      if (next.finished) {
        cue('finish');
        save(active, steps.length);
      } else {
        cue('change');
        setPlayer(next);
      }
      return;
    }
    // Cuenta regresiva audible 3-2-1.
    const sec = Math.ceil(remainingMs(player.countdown, now) / 1000);
    if (player.countdown.endAt !== null && sec <= 3 && sec >= 1 && lastTick.current !== sec) cue('tick');
    lastTick.current = sec;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  if (!session) {
    return (
      <div className="page">
        <p>Sesión no encontrada.</p>
        <button className="btn" onClick={onExit}>
          Volver
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="page has-actionbar">
        <div className="ring-stage">
          <Ring tone="suave">
            <Check size={52} strokeWidth={2.5} aria-hidden />
          </Ring>
        </div>
        <div className="stack">
          <header className="center">
            <h1>Natación guardada</h1>
            <p className="muted">{session.title}</p>
          </header>
          <dl className="facts" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div>
              <dt>Duración</dt>
              <dd>{formatElapsed(done.endedAt - done.startedAt)}</dd>
            </div>
            <div>
              <dt>Tramos</dt>
              <dd>
                {done.completedSteps} de {done.totalSteps}
              </dd>
            </div>
          </dl>
        </div>
        <div className="actionbar">
          <button className="btn btn-blue btn-big btn-block" onClick={onExit}>
            Listo
          </button>
        </div>
      </div>
    );
  }

  if (!active || !player) {
    if (start) return null; // arranca en el primer efecto
    return (
      <div className="page mode-page has-actionbar">
        <div className="topbar">
          <button className="btn-round" onClick={onExit} aria-label="Volver">
            <ChevronLeft size={24} />
          </button>
          <div className="topbar-mid">
            <strong>Opciones</strong>
          </div>
          <span />
        </div>
        <div className="stack" style={{ paddingTop: 14 }}>
          <header className="center">
            <h1>{session.title}</h1>
            <p className="muted">
              {Math.round(totalSwimSec(steps) / 60)} min en {session.blocks.length} bloques
            </p>
          </header>
          <div className="group">
            <SwitchRow
              title="Tengo cinturón de nado estático"
              hint='Cambia "en óvalo" por "atado al cinturón".'
              checked={belt}
              onChange={(v) => update((d) => ({ ...d, settings: { ...d.settings, swimBelt: v } }))}
            />
          </div>
          <Callout tone="swim">{SWIM_FIXED_NOTE}</Callout>
          {SWIM_DEFINITIONS.map((d) => (
            <section key={d.term} className="card">
              <h2>{d.term}</h2>
              <p className="soft">{d.text}</p>
            </section>
          ))}
        </div>
        <div className="actionbar">
          <button className="btn btn-blue btn-big btn-block" onClick={begin}>
            Empezar natación
          </button>
        </div>
      </div>
    );
  }

  const step = steps[player.index];
  const next = steps[player.index + 1];
  const rem = remainingMs(player.countdown, now);
  const paused = player.countdown.endAt === null;

  return (
    <div className={`full player tone-${step.intensity}`}>
      <div className="full-in">
        <div className="topbar">
          <button className="btn-round" onClick={onExit} aria-label="Salir (queda guardado)">
            <X size={24} />
          </button>
          <div className="topbar-mid">
            <strong>{step.blockName}</strong>
            <span>Faltan {formatElapsed(swimRemainingTotalMs(steps, player, now))}</span>
          </div>
          <button
            className="btn btn-quiet"
            onClick={() => {
              if (confirm('¿Terminar la natación y guardarla?')) save(active, player.index);
            }}
          >
            Terminar
          </button>
        </div>

        <div className="full-main">
          <div>
            {step.counter && (
              <div className="player-count">
                {step.counter.split(' · ').map((c) => (
                  <span key={c}>{c.replace('/', ' de ')}</span>
                ))}
              </div>
            )}
            <h1 className="player-name">{step.name}</h1>
          </div>
          <Ring value={1 - progress(player.countdown, now)} tone={step.intensity}>
            <Clock ms={rem} paused={paused} />
          </Ring>
          <p className="player-text">{applyBelt(step.instruction, belt)}</p>
        </div>

        <p className="player-next">{next ? `Sigue: ${next.name}, ${formatClock(next.durationSec * 1000)}` : 'Es el último tramo'}</p>

        <div className="player-controls">
          <button className="btn-round" disabled={player.index === 0} onClick={() => setPlayer(gotoSwimStep(steps, player, player.index - 1, Date.now()))} aria-label="Tramo anterior">
            <SkipBack size={30} fill="currentColor" />
          </button>
          <button className="btn-round main" onClick={() => setPlayer(toggleSwimPause(player, Date.now()))} aria-label={paused ? 'Seguir' : 'Pausar'}>
            {paused ? <Play size={42} fill="currentColor" /> : <Pause size={42} fill="currentColor" />}
          </button>
          <button
            className="btn-round"
            onClick={() => {
              if (player.index >= steps.length - 1) {
                if (confirm('Es el último tramo. ¿Terminar?')) save(active, steps.length);
              } else setPlayer(gotoSwimStep(steps, player, player.index + 1, Date.now()));
            }}
            aria-label="Tramo siguiente"
          >
            <SkipForward size={30} fill="currentColor" />
          </button>
        </div>
        <SwimVideos videos={step.videos} />
        <p className="small center soft">{SWIM_FIXED_NOTE}</p>
      </div>
    </div>
  );
}
