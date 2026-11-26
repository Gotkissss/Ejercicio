/**
 * Sonido (Web Audio API) y vibración (navigator.vibrate).
 * El audio debe "desbloquearse" con un toque del usuario (iOS/Android):
 * llama a unlockAudio() desde cualquier botón.
 */

let ctx: AudioContext | null = null;
let soundOn = true;
let vibrationOn = true;

export function setFeedbackPrefs(prefs: { sound: boolean; vibration: boolean }) {
  soundOn = prefs.sound;
  vibrationOn = prefs.vibration;
}

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume();
}

function tone(freq: number, startOffset: number, duration: number, volume = 0.35) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + startOffset;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export type Cue = 'end' | 'warn' | 'tick' | 'change' | 'finish';

export function cue(kind: Cue) {
  if (soundOn) {
    unlockAudio();
    switch (kind) {
      case 'end':
        tone(880, 0, 0.18);
        tone(880, 0.25, 0.18);
        tone(1320, 0.5, 0.45);
        break;
      case 'warn':
        tone(660, 0, 0.15, 0.25);
        break;
      case 'tick':
        tone(520, 0, 0.08, 0.2);
        break;
      case 'change':
        tone(988, 0, 0.2);
        tone(1318, 0.22, 0.35);
        break;
      case 'finish':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.18, 0.3));
        break;
    }
  }
  if (vibrationOn && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    const patterns: Record<Cue, number | number[]> = {
      end: [300, 120, 300, 120, 500],
      warn: 150,
      tick: 0,
      change: [400, 150, 400],
      finish: [200, 100, 200, 100, 600],
    };
    const p = patterns[kind];
    if (p) {
      try {
        navigator.vibrate(p);
      } catch {
        /* algunos navegadores lo bloquean */
      }
    }
  }
}
