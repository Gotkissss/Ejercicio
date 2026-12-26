import type { SwimIntensity, SwimPart, SwimSession, VideoSearch } from '../data/routine';
import type { Countdown } from './types';
import { pauseCountdown, remainingMs, resumeCountdown, startCountdown } from './timer';

export interface SwimStep {
  blockId: string;
  blockName: string;
  blockIndex: number;
  name: string;
  instruction: string;
  durationSec: number;
  intensity: SwimIntensity;
  /** Contador de repeticiones, p. ej. "Ronda 2/3 · Rep 5/8". */
  counter?: string;
  videos?: VideoSearch[];
}

function expandParts(parts: SwimPart[], counters: string[], out: Omit<SwimStep, 'blockId' | 'blockName' | 'blockIndex' | 'videos'>[]) {
  for (const p of parts) {
    if (p.type === 'interval') {
      out.push({
        name: p.name,
        instruction: p.instruction,
        durationSec: p.durationSec,
        intensity: p.intensity,
        counter: counters.length ? counters.join(' · ') : undefined,
      });
    } else {
      for (let i = 0; i < p.times; i++) {
        expandParts(p.parts, [...counters, `${p.label} ${i + 1}/${p.times}`], out);
        if (p.between && i < p.times - 1) {
          out.push({
            name: p.between.name,
            instruction: p.between.instruction,
            durationSec: p.between.durationSec,
            intensity: p.between.intensity,
            counter: [...counters, `Entre ${p.label.toLowerCase()} ${i + 1} y ${i + 2}`].join(' · '),
          });
        }
      }
    }
  }
}

/** Expande la sesión en una lista plana de tramos (los intervalos repetidos se desdoblan). */
export function expandSwim(session: SwimSession): SwimStep[] {
  const steps: SwimStep[] = [];
  session.blocks.forEach((block, blockIndex) => {
    const out: Omit<SwimStep, 'blockId' | 'blockName' | 'blockIndex' | 'videos'>[] = [];
    expandParts(block.parts, [], out);
    for (const s of out) {
      steps.push({ ...s, blockId: block.id, blockName: block.name, blockIndex, videos: block.videos });
    }
  });
  return steps;
}

/** Minutos (redondeados) de cada bloque, en orden. */
export function blockMinutes(session: SwimSession): number[] {
  const steps = expandSwim(session);
  return session.blocks.map((_, i) => Math.round(totalSwimSec(steps.filter((s) => s.blockIndex === i)) / 60));
}

export function totalSwimSec(steps: SwimStep[]): number {
  return steps.reduce((acc, s) => acc + s.durationSec, 0);
}

/** Cambia "en óvalo" por "atado al cinturón" si se usa cinturón de nado estático. */
export function applyBelt(text: string, belt: boolean): string {
  if (!belt) return text;
  return text
    .replace(/\ben óvalo\b/gi, 'atado al cinturón')
    .replace(/^Óvalo suave/, 'Suave atado al cinturón');
}

// ---------- Reproductor ----------

export interface SwimPlayer {
  index: number;
  countdown: Countdown;
  finished: boolean;
}

export function startSwim(steps: SwimStep[], now: number, index = 0): SwimPlayer {
  return { index, countdown: startCountdown(steps[index].durationSec * 1000, now), finished: false };
}

/**
 * Avanza el reproductor hasta `now`. Si la pantalla estuvo apagada varios tramos,
 * los recorre todos: cada tramo empieza exactamente cuando terminó el anterior,
 * así que el tiempo total nunca se desfasa. Devuelve cuántos cambios hubo.
 */
export function advanceSwim(steps: SwimStep[], p: SwimPlayer, now: number): { player: SwimPlayer; changes: number } {
  let player = p;
  let changes = 0;
  while (!player.finished && player.countdown.endAt !== null && now >= player.countdown.endAt) {
    if (player.index >= steps.length - 1) {
      player = { ...player, finished: true };
      changes++;
      break;
    }
    const index = player.index + 1;
    const durationMs = steps[index].durationSec * 1000;
    player = {
      index,
      finished: false,
      countdown: { durationMs, endAt: player.countdown.endAt + durationMs, pausedRemainingMs: null },
    };
    changes++;
  }
  return { player, changes };
}

/** Salta a otro tramo (anterior/siguiente). Si estaba en pausa, sigue en pausa. */
export function gotoSwimStep(steps: SwimStep[], p: SwimPlayer, index: number, now: number): SwimPlayer {
  const i = Math.min(Math.max(0, index), steps.length - 1);
  const fresh = startCountdown(steps[i].durationSec * 1000, now);
  const paused = p.countdown.endAt === null;
  return { index: i, finished: false, countdown: paused ? pauseCountdown(fresh, now) : fresh };
}

export function toggleSwimPause(p: SwimPlayer, now: number): SwimPlayer {
  return {
    ...p,
    countdown: p.countdown.endAt === null ? resumeCountdown(p.countdown, now) : pauseCountdown(p.countdown, now),
  };
}

/** Segundos restantes de toda la sesión (tramo actual + los que faltan). */
export function swimRemainingTotalMs(steps: SwimStep[], p: SwimPlayer, now: number): number {
  if (p.finished) return 0;
  let ms = remainingMs(p.countdown, now);
  for (let i = p.index + 1; i < steps.length; i++) ms += steps[i].durationSec * 1000;
  return ms;
}
