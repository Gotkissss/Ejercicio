import { BookOpen, Droplets, Dumbbell, Footprints, Heart, Laptop, LockKeyhole, Moon, NotebookPen, PhoneOff, Piano, Salad, Sprout, Utensils, type LucideIcon } from 'lucide-react';

/** Mismos colores que las etiquetas de músculos, en el orden en que se reparten. */
const COLORS: { color: string; ink: string }[] = [
  { color: '#8f94ff', ink: '#0a0a0a' },
  { color: '#eef840', ink: '#0a0a0a' },
  { color: '#f5f5f5', ink: '#0a0a0a' },
  { color: '#c8acf0', ink: '#0a0a0a' },
  { color: '#66dcff', ink: '#0a0a0a' },
  { color: '#ffd35c', ink: '#0a0a0a' },
  { color: '#aef4dd', ink: '#0a0a0a' },
  { color: '#efb1e7', ink: '#0a0a0a' },
  { color: '#ff9a7a', ink: '#0a0a0a' },
  { color: '#7be8b0', ink: '#0a0a0a' },
];

export const habitColor = (index: number) => COLORS[index % COLORS.length];

/** Emoji de Notion → ícono de línea. Los que no estén aquí se muestran como emoji. */
export const HABIT_ICONS: Record<string, LucideIcon> = {
  '🌙': Moon,
  '🏋': Dumbbell,
  '🎹': Piano,
  '📚': BookOpen,
  '💻': Laptop,
  '🔐': LockKeyhole,
  '🥗': Salad,
  '📝': NotebookPen,
  '📓': NotebookPen,
  '📵': PhoneOff,
  '🌱': Sprout,
  '💧': Droplets,
  '🍽': Utensils,
  '🚶': Footprints,
  '❤': Heart,
};
