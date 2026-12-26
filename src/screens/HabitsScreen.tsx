import { useState, type CSSProperties } from 'react';
import { Check, ChevronLeft, ChevronRight, CloudOff, CloudUpload } from 'lucide-react';
import { HABIT_ICONS, habitColor } from '../data/habitLooks';
import { addDays, countDay, countIn, isoWeek, mondayOf, weekLabel, weekOf, type Habit, type HabitDays } from '../lib/habits';
import { localDate } from '../lib/units';
import { syncHabits, toggleHabit, useHabits, useHabitsSync } from '../habitsStore';
import { useStore } from '../store';
import { Callout, Ring } from '../components/ui';

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const dayNumber = (iso: string) => Number(iso.slice(8));

type View = 'week' | 'day';

export function HabitsScreen() {
  const today = localDate();
  const [view, setView] = useState<View>('day');
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [date, setDate] = useState(today);
  const { habits, days, status, message, waiting } = useHabits();
  const { data } = useStore();

  // Si la app se quedó abierta y cambió el día, "hoy" avanza con él.
  const [seenToday, setSeenToday] = useState(today);
  if (seenToday !== today) {
    setSeenToday(today);
    setDate(today);
    setMonday(mondayOf(today));
  }

  useHabitsSync(view === 'day' ? mondayOf(date) : monday);

  const toggle = (iso: string, id: string) => {
    if (data.settings.vibration) navigator.vibrate?.(15);
    toggleHabit(iso, id);
  };

  return (
    <div>
      <div className="seg" role="group" aria-label="Vista">
        {(['day', 'week'] as const).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} aria-pressed={view === v} onClick={() => setView(v)}>
            {v === 'day' ? 'Hoy' : 'Semana'}
          </button>
        ))}
      </div>

      <SyncNote {...{ status, message, waiting }} />

      {habits.length === 0 ? (
        status === 'loading' ? (
          <p className="habits-empty muted center">Leyendo tus hábitos de Notion…</p>
        ) : (
          status === 'ok' && <p className="habits-empty muted center">Agrega casillas al Habit Tracker en Notion y aparecerán aquí.</p>
        )
      ) : view === 'day' ? (
        <DayView {...{ habits, days, date, today, toggle }} onDate={setDate} />
      ) : (
        <WeekView {...{ habits, days, monday, today, toggle }} onMonday={setMonday} />
      )}
    </div>
  );
}

/** Aviso solo cuando hace falta: sin conexión, cambios por subir o algo por configurar. */
function SyncNote({ status, message, waiting }: { status: string; message: string; waiting: number }) {
  if (status === 'no-token' || status === 'no-password') {
    return (
      <div className="habits-note">
        <Callout tone="warning">
          {status === 'no-token' ? (
            <>Falta conectar Notion: agrega la variable <strong>NOTION_TOKEN</strong> en Railway.</>
          ) : (
            <>Para proteger tu Notion, los hábitos necesitan contraseña: agrega <strong>APP_USER</strong> y <strong>APP_PASSWORD</strong> en Railway.</>
          )}
        </Callout>
      </div>
    );
  }
  if (status !== 'offline' && status !== 'error' && status !== 'login') return null;
  const Icon = waiting ? CloudUpload : CloudOff;
  const pending = waiting === 1 ? '1 cambio por subir' : `${waiting} cambios por subir`;
  return (
    <button className="habits-sync" onClick={() => (status === 'login' ? window.location.reload() : void syncHabits())} aria-live="polite">
      <Icon size={18} aria-hidden />
      <span className="grow">
        {status === 'offline' ? 'Sin conexión' : message.replace(/\.$/, '')}
        {waiting > 0 && `. ${pending}`}
      </span>
      <span className="habits-retry">{status === 'login' ? 'Entrar' : 'Reintentar'}</span>
    </button>
  );
}

function HabitIcon({ habit, size }: { habit: Habit; size: number }) {
  const Icon = HABIT_ICONS[habit.emoji.replace(/\uFE0F/g, '')];
  if (Icon) return <Icon size={size} aria-hidden />;
  return (
    <span aria-hidden style={{ fontSize: size * 0.9, lineHeight: 1 }}>
      {habit.emoji || habit.name.charAt(0)}
    </span>
  );
}

const look = (i: number) => {
  const { color, ink } = habitColor(i);
  return { '--c': color, '--ink': ink } as CSSProperties;
};

interface ViewProps {
  habits: Habit[];
  days: HabitDays;
  today: string;
  toggle: (date: string, id: string) => void;
}

function DayView({ habits, days, date, today, toggle, onDate }: ViewProps & { date: string; onDate: (d: string) => void }) {
  const week = weekOf(mondayOf(today));
  const done = countDay(days, date, habits);
  const total = habits.length;
  const name = date === today ? 'hoy' : date === addDays(today, -1) ? 'ayer' : `el ${DAY_NAMES[week.indexOf(date)]?.toLowerCase() ?? ''}`;

  return (
    <>
      <div className="days habit-days" role="group" aria-label="Elegir día">
        {week.map((d, i) => {
          const n = countDay(days, d, habits);
          return (
            <button
              key={d}
              className={`day ${d === today ? 'is-today' : ''}`}
              disabled={d > today}
              aria-pressed={d === date}
              aria-label={`${DAY_NAMES[i]} ${dayNumber(d)}: ${n} de ${total}`}
              onClick={() => onDate(d)}
            >
              <span className="day-name">{DAY_NAMES[i].slice(0, 3)}</span>
              <span className="day-num">{dayNumber(d)}</span>
              <span className="day-fill" aria-hidden>
                <i style={{ width: `${(n / total) * 100}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="ring-stage habit-ring">
        <Ring value={done / total} pulse={done === total}>
          <strong className="habit-count num">
            {done}
            <span>/{total}</span>
          </strong>
          <span className="small muted">{done === total ? '¡Día completo!' : name}</span>
        </Ring>
      </div>

      <ul className="cards habit-cards">
        {habits.map((h, i) => {
          const on = days[date]?.includes(h.id) ?? false;
          return (
            <li key={h.id}>
              <button className="habit-card" style={look(i)} aria-pressed={on} onClick={() => toggle(date, h.id)}>
                <span className="habit-icon">
                  <HabitIcon habit={h} size={24} />
                </span>
                <span className="grow">
                  <h3>{h.name}</h3>
                  {h.detail && <span className="habit-detail">{h.detail}</span>}
                </span>
                <span className="habit-check" aria-hidden>
                  {on && <Check size={18} strokeWidth={3.2} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function WeekView({ habits, days, monday, today, toggle, onMonday }: ViewProps & { monday: string; onMonday: (d: string) => void }) {
  const week = weekOf(monday);
  const isCurrent = monday === mondayOf(today);
  return (
    <section className="habit-week">
      <header className="week-nav">
        <button className="btn-round" aria-label="Semana anterior" onClick={() => onMonday(addDays(monday, -7))}>
          <ChevronLeft size={22} />
        </button>
        <div className="grow center">
          <h2>{isCurrent ? 'Esta semana' : `Semana ${isoWeek(monday)}`}</h2>
          <p className="muted small num">{weekLabel(monday)}</p>
        </div>
        <button className="btn-round" aria-label="Semana siguiente" disabled={isCurrent} onClick={() => onMonday(addDays(monday, 7))}>
          <ChevronRight size={22} />
        </button>
      </header>

      <div className="week-card">
        <div className="week-days" aria-hidden>
          {week.map((d, i) => (
            <span key={d} className={d === today ? 'is-today' : ''}>
              {DAY_NAMES[i].slice(0, 3)}
            </span>
          ))}
        </div>
        {habits.map((h, i) => {
          const n = countIn(days, week, h.id);
          return (
            <div key={h.id} className="week-habit" style={look(i)} role="group" aria-label={`${h.name}: ${n} de ${h.goal}`}>
              <div className="week-head">
                <HabitIcon habit={h} size={20} />
                <h3 className="grow">{h.name}</h3>
                <span className={`num ${n >= h.goal ? 'reached' : 'muted'}`}>
                  {n}/{h.goal}
                </span>
              </div>
              <div className="week-cells">
                {week.map((d, j) => {
                  const on = days[d]?.includes(h.id) ?? false;
                  return (
                    <button
                      key={d}
                      className={`cell ${d === today ? 'is-today' : ''}`}
                      disabled={d > today}
                      aria-pressed={on}
                      aria-label={`${h.name}, ${DAY_NAMES[j].toLowerCase()} ${dayNumber(d)}`}
                      onClick={() => toggle(d, h.id)}
                    >
                      {on && <Check size={20} strokeWidth={2.8} aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
