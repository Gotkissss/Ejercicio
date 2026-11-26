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
import { Callout, SwitchRow } from '../components/ui';
import { ChevronLeft, ChevronRight, CircleCheck, Pause, Play, SkipBack, SkipForward, Timer, X } from 'lucide-react';

export function SwimScreen({ sessionId, onExit }: { sessionId: string; onExit: () => void }) {
  const { data, update } = useStore();
  const session = SWIM_SESSIONS[sessionId];
  const steps = useMemo(() => (session ? expandSwim(session) : []), [session]);
  const active = data.activeSwim?.sessionId === sessionId && !data.activeSwim.finished ? data.activeSwim : null;
  const belt = data.settings.swimBelt;
  const [done, setDone] = useState<SwimLog | null>(null);
  const now = useNow(Boolean(active), 200);
  useWakeLock(true);

  const player: SwimPlayer | null = active ? { index: active.index, countdown: active.countdown, finished: active.finished } : null;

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
      <div className="page mode-page swim-mode">
        <div className="stack" style={{ paddingTop: 24 }}>
          <div className="stack-sm center">
            <span className="icon-tile swim" style={{ width: 56, height: 56, borderRadius: 16 }}>
              <CircleCheck size={30} />
            </span>
            <span className="eyebrow">Natación completada</span>
            <h1>{session.title}</h1>
          </div>
          <div className="kpis two">
            <div className="kpi">
              <span className="kpi-label">Duración</span>
              <span className="kpi-value">{formatElapsed(done.endedAt - done.startedAt)}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Tramos</span>
              <span className="kpi-value">
                {done.completedSteps}/{done.totalSteps}
              </span>
            </div>
          </div>
          <button className="btn btn-swim btn-block btn-xl" onClick={onExit}>
            Listo
          </button>
        </div>
      </div>
    );
  }

  if (!active || !player) {
    return (
      <div className="page mode-page swim-mode">
        <div className="session-bar">
          <button className="btn btn-ghost btn-icon" onClick={onExit} aria-label="Volver">
            <ChevronLeft size={22} />
          </button>
          <div className="session-title">
            <span className="small muted">Natación</span>
          </div>
          <span style={{ width: 48 }} />
        </div>
        <div className="stack" style={{ paddingTop: 16 }}>
          <div className="page-title" style={{ paddingTop: 0 }}>
            <span className="eyebrow">Preparar sesión</span>
            <h1>{session.title}</h1>
          </div>
          <div className="kpis">
            <div className="kpi">
              <span className="kpi-label">Duración</span>
              <span className="kpi-value">{Math.round(totalSwimSec(steps) / 60)}</span>
              <span className="kpi-sub">minutos</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Bloques</span>
              <span className="kpi-value">{session.blocks.length}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Tramos</span>
              <span className="kpi-value">{steps.length}</span>
              <span className="kpi-sub">automáticos</span>
            </div>
          </div>
          <Callout tone="swim">{SWIM_FIXED_NOTE}</Callout>
          <div className="group">
            <SwitchRow
              title="Tengo cinturón de nado estático"
              hint='Cambia "en óvalo" por "atado al cinturón".'
              checked={belt}
              onChange={(v) => update((d) => ({ ...d, settings: { ...d.settings, swimBelt: v } }))}
            />
          </div>
          <section className="card">
            <h4 style={{ marginTop: 0 }}>Bloques</h4>
            <ol className="data-list numbered">
              {session.blocks.map((b) => (
                <li key={b.id} style={{ flexWrap: 'wrap' }}>
                  <span className="label">
                    {b.name}
                    <span className="sub">{applyBelt(b.summary, belt)}</span>
                    {b.videos && (
                      <span style={{ display: 'block', marginTop: 8 }}>
                        <SwimVideos videos={b.videos} />
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <details className="card">
            <summary>
              Definiciones <ChevronRight size={18} className="chev" />
            </summary>
            <div className="stack-sm">
              {SWIM_DEFINITIONS.map((d) => (
                <p key={d.term} className="small" style={{ color: 'var(--text-2)' }}>
                  <strong style={{ color: 'var(--text)' }}>{d.term}:</strong> {d.text}
                </p>
              ))}
            </div>
          </details>
          <button
            className="btn btn-swim btn-block btn-xl"
            onClick={() => {
              unlockAudio();
              const t = Date.now();
              const p = startSwim(steps, t);
              update((d) => ({
                ...d,
                activeSwim: { sessionId, startedAt: t, date: localDate(t), index: p.index, countdown: p.countdown, finished: false },
              }));
            }}
          >
            <Play size={20} /> Comenzar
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
    <div className={`page mode-page swim-mode swim-player int-${step.intensity}`}>
      <div className="session-bar">
        <button className="btn btn-ghost btn-icon" onClick={onExit} aria-label="Salir (queda guardado)">
          <X size={22} />
        </button>
        <div className="session-title">
          <span className="small muted">
            Bloque {step.blockIndex + 1}/{session.blocks.length} · {step.blockName}
          </span>
          <span className="stopwatch">
            <Timer size={16} /> Faltan {formatElapsed(swimRemainingTotalMs(steps, player, now))}
          </span>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (confirm('¿Terminar la natación y guardarla?')) save(active, player.index);
          }}
        >
          Terminar
        </button>
      </div>

      <div className="swim-body">
        {step.counter && <span className="pill pill-swim swim-counter">{step.counter}</span>}
        <h1 className="swim-name">{step.name}</h1>
        <div className={`swim-clock ${paused ? 'paused' : ''}`} aria-live="polite">
          {formatClock(rem)}
        </div>
        <div className="progress big">
          <div className="progress-fill" style={{ width: `${progress(player.countdown, now) * 100}%` }} />
        </div>
        <p className="swim-instruction">{applyBelt(step.instruction, belt)}</p>
        <div className="swim-next">
          <div>
            <span className="eyebrow">Siguiente</span>
            <div className="swim-next-name">{next ? next.name : 'Fin de la sesión'}</div>
          </div>
          {next && <span className="pill num">{formatClock(next.durationSec * 1000)}</span>}
        </div>
      </div>

      <div className="swim-controls">
        <button className="btn btn-xl" disabled={player.index === 0} onClick={() => setPlayer(gotoSwimStep(steps, player, player.index - 1, Date.now()))} aria-label="Tramo anterior">
          <SkipBack size={28} />
        </button>
        <button className="btn btn-xl btn-swim grow" onClick={() => setPlayer(toggleSwimPause(player, Date.now()))}>
          {paused ? <Play size={28} /> : <Pause size={28} />} {paused ? 'Seguir' : 'Pausa'}
        </button>
        <button
          className="btn btn-xl"
          onClick={() => {
            if (player.index >= steps.length - 1) {
              if (confirm('Es el último tramo. ¿Terminar?')) save(active, steps.length);
            } else setPlayer(gotoSwimStep(steps, player, player.index + 1, Date.now()));
          }}
          aria-label="Tramo siguiente"
        >
          <SkipForward size={28} />
        </button>
      </div>
      <SwimVideos videos={step.videos} />
      <p className="small muted" style={{ marginTop: 12 }}>
        {SWIM_FIXED_NOTE}
      </p>
    </div>
  );
}
