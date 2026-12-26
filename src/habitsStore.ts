import type { Habit } from './lib/habits';
import { createMarks } from './lib/marks';

/** Hábitos del Habit Tracker de Notion. */
export const habitMarks = createMarks({ storeKey: 'mi-rutina-habitos', path: '/api/habits', empty: { habits: [] as Habit[] } });
