import { useEffect, useState } from 'react';

/**
 * Devuelve Date.now() y vuelve a renderizar periódicamente mientras `active`.
 * El valor solo sirve para pintar: todos los cálculos usan timestamps, así que
 * no importa si el navegador congela los intervalos con la pantalla apagada.
 */
export function useNow(active: boolean, intervalMs = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [active, intervalMs]);
  return now;
}
