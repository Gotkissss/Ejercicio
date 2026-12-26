/** Grupos musculares: nombre, color de su etiqueta y desde dónde se ve en la figura. */
export type Muscle =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'rear-delts'
  | 'biceps'
  | 'triceps'
  | 'abs'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export interface MuscleInfo {
  label: string;
  /** Fondo de la etiqueta y color con el que se ilumina la figura. */
  color: string;
  /** Color del texto sobre `color`. */
  ink: string;
  view: 'front' | 'back';
  half: 'upper' | 'lower';
}

const DARK = '#0a0a0a';

export const MUSCLES: Record<Muscle, MuscleInfo> = {
  chest: { label: 'Pecho', color: '#eef840', ink: DARK, view: 'front', half: 'upper' },
  back: { label: 'Espalda', color: '#c8acf0', ink: DARK, view: 'back', half: 'upper' },
  shoulders: { label: 'Hombro', color: '#aef4dd', ink: DARK, view: 'front', half: 'upper' },
  'rear-delts': { label: 'Hombro posterior', color: '#aef4dd', ink: DARK, view: 'back', half: 'upper' },
  biceps: { label: 'Bíceps', color: '#efb1e7', ink: DARK, view: 'front', half: 'upper' },
  triceps: { label: 'Tríceps', color: '#ffd35c', ink: DARK, view: 'back', half: 'upper' },
  abs: { label: 'Abdomen', color: '#8d4be0', ink: '#ffffff', view: 'front', half: 'upper' },
  quads: { label: 'Cuádriceps', color: '#f5f5f5', ink: DARK, view: 'front', half: 'lower' },
  hamstrings: { label: 'Isquios', color: '#4a50f5', ink: '#ffffff', view: 'back', half: 'lower' },
  glutes: { label: 'Glúteos', color: '#ffcbd3', ink: DARK, view: 'back', half: 'lower' },
  calves: { label: 'Pantorrillas', color: '#66dcff', ink: DARK, view: 'back', half: 'lower' },
};
