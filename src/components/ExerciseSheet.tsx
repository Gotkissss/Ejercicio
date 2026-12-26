import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_TEMPO, type Exercise } from '../data/routine';
import { formatClock } from '../lib/timer';
import { Body, MuscleTag } from './Body';
import { ExerciseVideos } from './VideoButtons';

/** Series y reps en texto corto: "4 × 8–12". */
export function setsLabel(e: Exercise, sets = e.sets): string {
  if (e.timed) return `${sets} × ${e.timed.startSec} s`;
  const r = e.reps!;
  return `${sets} × ${r.min === r.max ? r.max : `${r.min}–${r.max}`}${e.perSide ? ' por lado' : ''}`;
}

/** Pasos y errores de un ejercicio. Se usa en la ficha y durante el entrenamiento. */
export function HowTo({ e }: { e: Exercise }) {
  return (
    <div className="stack">
      <section>
        <h2>Cómo se hace</h2>
        <ol className="steps">
          {e.instructions.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Errores comunes</h2>
        <ul className="steps">
          {e.commonMistakes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Ficha del ejercicio a pantalla completa. */
export function ExerciseSheet({ exercise: e, onClose }: { exercise: Exercise; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} aria-label={e.nameEs}>
      <div className="sheet-in">
        <button className="btn-round sheet-x" onClick={() => ref.current?.close()} aria-label="Cerrar">
          <X size={22} />
        </button>
        <Body muscles={e.muscles} className="thumb-hero" />
        <div className="center">
          <h1>{e.nameEs}</h1>
          <p className="muted">{e.nameEn}</p>
        </div>
        <div className="tags center-row">
          {e.muscles.map((m) => (
            <MuscleTag key={m} muscle={m} />
          ))}
        </div>
        <div className="tiles">
          <div className="tile">
            <strong>{setsLabel(e)}</strong>
          </div>
          <div className="tile">
            <span className="muted">Descanso</span> <strong className="iris-text">{formatClock(e.restSec * 1000)}</strong>
          </div>
        </div>
        <ExerciseVideos nameEn={e.nameEn} />
        <HowTo e={e} />
        <section>
          <h2>Tempo</h2>
          <p className="soft">{e.tempo ?? DEFAULT_TEMPO}</p>
        </section>
      </div>
    </dialog>
  );
}
