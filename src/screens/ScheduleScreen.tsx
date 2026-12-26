import { useState, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { notionColor } from '../data/notionColors';
import { useNow } from '../hooks/useNow';
import { mondayOf, weekOf } from '../lib/habits';
import { atMinute, clock, lasting, minuteOf, type Slot } from '../lib/schedule';
import { localDate } from '../lib/units';
import { scheduleMarks } from '../scheduleStore';
import { useStore } from '../store';
import { SyncNote } from '../components/SyncNote';
import { Ring } from '../components/ui';

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function ScheduleScreen() {
  const now = useNow(true, 10_000);
  const today = localDate(now);
  const { week, days, status, message, waiting } = scheduleMarks.useMarks();
  const { data } = useStore();
  // null = hoy, para que avance solo si la app queda abierta de un día a otro.
  const [picked, setPicked] = useState<string | null>(null);
  scheduleMarks.useSync(mondayOf(today));

  const dates = weekOf(mondayOf(today));
  const date = picked && dates.includes(picked) ? picked : today;
  const dayOf = (iso: string) => week[(dates.indexOf(iso) + 1) % 7] ?? { color: 'default', items: [] };
  const count = (iso: string) => dayOf(iso).items.filter((i) => days[iso]?.includes(i.id)).length;
  const { items, color } = dayOf(date);
  const empty = Object.keys(week).length === 0;

  const toggle = (id: string) => {
    if (data.settings.vibration) navigator.vibrate?.(15);
    scheduleMarks.toggle(date, id);
  };

  return (
    <div style={{ '--c': notionColor(color) } as CSSProperties}>
      <div className="days" role="group" aria-label="Elegir día">
        {dates.map((d, i) => {
          const total = dayOf(d).items.length;
          return (
            <button key={d} className={`day ${d === today ? 'is-today' : ''}`} aria-pressed={d === date} aria-label={`${DAY_NAMES[i]} ${Number(d.slice(8))}: ${count(d)} de ${total}`} onClick={() => setPicked(d === today ? null : d)}>
              <span className="day-name">{DAY_NAMES[i].slice(0, 3)}</span>
              <span className="day-num">{Number(d.slice(8))}</span>
              <span className="day-fill" aria-hidden>
                <i style={{ width: total ? `${(count(d) / total) * 100}%` : 0 }} />
              </span>
            </button>
          );
        })}
      </div>

      <SyncNote {...{ status, message, waiting }} onRetry={() => void scheduleMarks.sync()} />

      {empty ? (
        <p className="habits-empty muted center">{status === 'loading' ? 'Leyendo tu horario de Notion…' : status === 'ok' && 'Tu horario de Notion está vacío.'}</p>
      ) : (
        <>
          {date === today ? (
            <Now items={items} minute={minuteOf(now)} done={days[today] ?? []} toggle={toggle} />
          ) : (
            <h1 className="slot-title">{DAY_NAMES[dates.indexOf(date)]}</h1>
          )}
          {items.length ? (
            <ol className="slots">
              {items.map((item) => (
                <SlotRow key={item.id} item={item} done={days[date]?.includes(item.id) ?? false} current={date === today && atMinute(items, minuteOf(now)).current === item} locked={date > today} onToggle={() => toggle(item.id)} />
              ))}
            </ol>
          ) : (
            <p className="muted center">No hay nada en el horario de este día.</p>
          )}
        </>
      )}
    </div>
  );
}

/** El aro muestra cuánto queda de la actividad en curso; al tocarlo se completa. */
function Now({ items, minute, done, toggle }: { items: Slot[]; minute: number; done: string[]; toggle: (id: string) => void }) {
  const { current, next } = atMinute(items, minute);
  if (!items.length) return <div className="slot-gap" />;
  const isDone = !!current && done.includes(current.id);
  return (
    <div className="slot-now">
      <div className="ring-stage">
        {current ? (
          <button className="ring-btn" onClick={() => toggle(current.id)} aria-pressed={isDone} aria-label={`${current.name}, quedan ${lasting(current.end - minute)}. ${isDone ? 'Completada' : 'Completar'}`}>
            <Ring pulse={!isDone} value={(current.end - minute) / (current.end - current.start)}>
              <span className="slot-name">{current.name}</span>
              <span className="small muted">
                {isDone ? (
                  <span className="slot-done">
                    <Check size={15} strokeWidth={3} aria-hidden /> Completada
                  </span>
                ) : (
                  `quedan ${lasting(current.end - minute)}`
                )}
              </span>
            </Ring>
          </button>
        ) : (
          <Ring tone="descanso">
            <span className="slot-name">{next ? 'Libre' : 'Día terminado'}</span>
            {next && <span className="small muted">hasta las {clock(next.start)}</span>}
          </Ring>
        )}
      </div>
      {next && (
        <p className="center muted">
          Sigue <strong className="slot-next">{next.name}</strong> a las {clock(next.start)}
        </p>
      )}
    </div>
  );
}

function SlotRow({ item, done, current, locked, onToggle }: { item: Slot; done: boolean; current: boolean; locked: boolean; onToggle: () => void }) {
  return (
    <li className={`slot ${done ? 'is-done' : ''} ${current ? 'is-now' : ''}`}>
      <button disabled={locked} role="checkbox" aria-checked={done} onClick={onToggle}>
        <span className="slot-time num">{clock(item.start)}</span>
        <span className="slot-dot" aria-hidden>
          <i>{done && <Check size={15} strokeWidth={3.4} />}</i>
        </span>
        <span className="grow">
          <h3>{item.name}</h3>
          {item.end > item.start && <span className="small muted">{lasting(item.end - item.start)}</span>}
        </span>
      </button>
    </li>
  );
}
