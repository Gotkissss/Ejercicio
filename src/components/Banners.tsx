import { PROGRESSION } from '../data/routine';
import { isAdaptationWeek, isDeloadWeek } from '../lib/progression';
import { Callout } from './ui';

export function WeekBanners({ week }: { week: number }) {
  return (
    <>
      {isAdaptationWeek(week) && (
        <Callout tone="warning">
          <strong>
            Fase de adaptación · semana {week} de {PROGRESSION.adaptationWeeks}.
          </strong>{' '}
          Usa pesos cómodos y enfócate en la técnica.
        </Callout>
      )}
      {isDeloadWeek(week) && (
        <Callout tone="info">
          <strong>Semana de descarga sugerida.</strong> Mismos ejercicios, la mitad de series. Actívala al empezar la sesión.
        </Callout>
      )}
    </>
  );
}
