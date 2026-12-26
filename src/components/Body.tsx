import { MUSCLES, type Muscle } from '../data/muscles';

/**
 * Figura humana dibujada por piezas. Cada pieza pertenece a un músculo (o a
 * ninguno) y se ilumina con el color de su etiqueta. Solo se dibuja la mitad
 * derecha: la izquierda es su espejo.
 */
type Piece = { d: string; m?: Muscle[] };

const ARM: Piece[] = [
  { d: 'M81 69c4 1 6 7 7 14 1 5 0 9-2 9s-4-3-6-9c-2-7-2-14 1-14z' },
  { d: 'M86 94c2-1 4 1 4 4s-1 6-3 6-3-3-3-6c0-2 1-4 2-4z' },
];
const HEAD: Piece[] = [{ d: 'M50 3c6 0 9 5 9 11 0 4-2 8-4 10v6l-5 2z' }];

const FRONT: Piece[] = [
  ...HEAD,
  { d: 'M51 33l5-3c3 2 8 3 12 5-5-1-12 0-17 2z' },
  { d: 'M68 36c6-1 11 3 11 9 0 4-1 7-2 9-3-2-7-6-8-10-1-3-2-6-1-8z', m: ['shoulders'] },
  { d: 'M51 39c5-3 11-3 15-1 2 5 3 9 0 13-4 4-10 5-15 2z', m: ['chest'] },
  { d: 'M77 56c3 1 5 5 4 11-1 2-3 2-4 1-3-3-5-9-4-13 1-1 3 0 4 1z', m: ['biceps'] },
  ...ARM,
  { d: 'M51 57h7c1 3 1 6 0 8h-7zM51 67h7c1 3 1 6 0 8h-7zM51 77h7c0 5-2 11-7 15z', m: ['abs'] },
  { d: 'M60 56c2 0 5-2 7-4 1 7-2 13-2 20 0 6 2 10 3 14l-9 5c2-5 2-9 2-14 0-8 0-15-1-21z' },
  { d: 'M52 96c4-1 11-4 17-8 3 12 1 27-4 38-3 2-6 2-8 0-4-9-6-20-5-30z', m: ['quads'] },
  { d: 'M57 131c2 1 5 1 7 0 4 8 2 18-1 28h-4c-3-9-5-20-2-28z' },
  { d: 'M59 161h4c2 2 4 4 4 6h-9z' },
];

const BACK: Piece[] = [
  ...HEAD,
  { d: 'M51 33l5-3c3 2 8 3 12 5-6 2-12 8-17 17z', m: ['back'] },
  { d: 'M69 36c6-1 10 3 10 9 0 4-1 7-2 9-3-2-7-5-9-9-1-3-1-7 1-9z', m: ['rear-delts', 'shoulders'] },
  { d: 'M51 55c4-7 9-13 15-16 2 4 4 7 4 10-2 10-7 18-12 25l-7 3z', m: ['back'] },
  { d: 'M77 56c3 1 5 5 4 11-1 2-3 2-4 1-3-3-5-9-4-13 1-1 3 0 4 1z', m: ['triceps'] },
  ...ARM,
  { d: 'M51 80l8-4c3-3 5-7 7-11-1 8 1 14 2 20-6 0-12 1-17 4z' },
  { d: 'M51 92c5-4 12-5 17-4 4 7 3 15-3 18-5 2-10 1-14-2z', m: ['glutes'] },
  { d: 'M52 108c5 3 12 2 16-2 1 8-1 15-4 21-3 2-5 2-7 0-3-6-5-12-5-19z', m: ['hamstrings'] },
  { d: 'M57 131c2 1 5 1 7 0 5 7 4 15 0 21-2 1-4 1-5 0-4-6-5-14-2-21z', m: ['calves'] },
  { d: 'M59 155h4v5c2 2 4 4 4 6h-9z' },
];

export function Body({ muscles, className = '' }: { muscles: Muscle[]; className?: string }) {
  const main = MUSCLES[muscles[0]];
  const pieces = main.view === 'front' ? FRONT : BACK;
  const half = pieces.map((p, i) => {
    const hit = muscles.findIndex((m) => p.m?.includes(m));
    return <path key={i} d={p.d} fill={hit === 0 ? main.color : hit > 0 ? MUSCLES[muscles[hit]].color : '#4a4a50'} opacity={hit > 0 ? 0.6 : 1} />;
  });
  return (
    <span className={`thumb ${className}`} style={{ ['--glow' as string]: main.color }} aria-hidden>
      <svg viewBox={main.half === 'upper' ? '8 0 84 104' : '8 68 84 104'} preserveAspectRatio="xMidYMid meet">
        <g>{half}</g>
        <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
      </svg>
    </span>
  );
}

export function MuscleTag({ muscle }: { muscle: Muscle }) {
  const m = MUSCLES[muscle];
  return (
    <span className="tag" style={{ background: m.color, color: m.ink }}>
      {m.label}
    </span>
  );
}
