import { createMarks } from './lib/marks';
import type { Week } from './lib/schedule';

/** Horario de Notion. Lo completado se comparte con el widget de la compu. */
export const scheduleMarks = createMarks({
  storeKey: 'mi-rutina-horario',
  path: '/api/schedule',
  empty: { week: {} as Week, updating: false },
  again: (info) => info.updating,
});
