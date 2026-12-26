import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BellRing, Check, CloudOff, Link2Off } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { clearNotifications, pushSupport, testPush, type PushPrefs } from '../lib/push';
import { dayLabel, formatWorked, groupTasks, unseen, workedToday, type WorkTask } from '../lib/tekras';
import { linkTekras, markSeen, setPush, setShift, setTaskDone, syncTekras, unlinkTekras, useTekras } from '../tekrasStore';
import { Callout, Ring, SwitchRow } from '../components/ui';

/** Colores de etiqueta de Notion, en la paleta de la app. */
const TAGS: Record<string, string> = {
  gray: '#cfcfd4',
  default: '#cfcfd4',
  brown: '#d9b99b',
  orange: '#ffb27a',
  yellow: '#ffd35c',
  green: '#aef4dd',
  blue: '#8cc8ff',
  purple: '#c8acf0',
  pink: '#efb1e7',
  red: '#ff9a8f',
};
const FEW = 4;

export function TekrasScreen() {
  const s = useTekras();
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  // Lo nuevo se queda resaltado mientras se está en la sección, aunque ya cuente como visto.
  const news = unseen(s.tasks, s.seenAt).map((t) => t.id).join();
  useEffect(() => {
    if (!s.linked) return;
    if (news) setFresh((old) => new Set([...old, ...news.split(',')]));
    markSeen();
    void clearNotifications();
  }, [s.linked, news]);

  if (s.linked === null) {
    return s.error || s.offline ? <Notice text={s.error || 'Sin conexión'} /> : <p className="habits-empty muted center">Conectando con Tekras…</p>;
  }
  if (!s.linked) return <LinkForm />;

  const groups = groupTasks(s.tasks, s.today);
  const left = groups.today.filter((t) => !t.done).length;
  const card = (t: WorkTask) => <TaskCard key={t.id} task={t} today={s.today} fresh={fresh.has(t.id)} />;

  return (
    <div>
      <ShiftRing />
      {(s.error || s.offline) && <Notice text={s.error || 'Sin conexión: esto es lo último que se leyó'} />}
      <div className="stack">
        <PushInvite />
        <section className="stack-sm">
          <h2>
            Hoy <span className="count num">{left || ''}</span>
          </h2>
          {groups.today.length ? <ul className="cards">{groups.today.map(card)}</ul> : <p className="muted">No tienes tareas para hoy.</p>}
        </section>
        {groups.late.length > 0 && <Group title="Atrasadas" count={groups.late.length} items={groups.late.map(card)} />}
        {groups.later.length > 0 && <Later days={groups.later} today={s.today} card={card} />}
        <Options />
      </div>
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <button className="habits-sync" style={{ marginBottom: 18 }} onClick={() => void syncTekras(true)} aria-live="polite">
      <CloudOff size={18} aria-hidden />
      <span className="grow">{text.replace(/\.$/, '')}</span>
      <span className="habits-retry">Reintentar</span>
    </button>
  );
}

/** La jornada usa el mismo aro con el que se empieza a entrenar. */
function ShiftRing() {
  const { shift } = useTekras();
  const now = useNow(shift.online, 15_000);
  const worked = workedToday(shift, now);
  const counting = shift.online || worked >= 60_000;
  const toggle = () => {
    const ask = shift.online ? '¿Terminar tu jornada?' : '¿Iniciar tu jornada? Tu jefe recibirá un aviso de tu entrada.';
    if (confirm(ask)) void setShift(!shift.online);
  };
  return (
    <div className="ring-stage shift-ring">
      <button className="ring-btn" onClick={toggle} aria-label={shift.online ? `Terminar jornada, llevas ${formatWorked(worked)}` : 'Iniciar jornada'}>
        <Ring pulse={shift.online} tone={shift.online ? 'iris' : 'descanso'}>
          {counting && <strong className="shift-time num">{formatWorked(worked)}</strong>}
          <span className={counting ? 'small muted' : ''}>{shift.online ? 'Terminar' : 'Iniciar jornada'}</span>
        </Ring>
      </button>
    </div>
  );
}

function TaskCard({ task, today, fresh }: { task: WorkTask; today: string; fresh: boolean }) {
  return (
    <li className={`task-card ${task.done ? 'is-done' : ''} ${fresh ? 'is-new' : ''}`}>
      <button className="task-check" role="checkbox" aria-checked={task.done} aria-label={`Completar: ${task.title}`} onClick={() => void setTaskDone(task.id, !task.done)}>
        <span>{task.done && <Check size={17} strokeWidth={3.2} aria-hidden />}</span>
      </button>
      <div className="grow">
        <h3>{task.title}</h3>
        {task.boss?.note && <p className="task-note">{task.boss.note}</p>}
        <p className="task-meta">
          {task.boss && <span className="tag tag-boss">{fresh ? 'Nueva de tu jefe' : 'De tu jefe'}</span>}
          {task.tags.map((t) => (
            <span key={t.name} className="task-tag" style={{ color: TAGS[t.color] ?? TAGS.default }}>
              {t.name}
            </span>
          ))}
          {task.date < today && <span className="muted">{dayLabel(task.date, today)}</span>}
        </p>
      </div>
    </li>
  );
}

function Group({ title, count, items }: { title: string; count: number; items: ReactNode[] }) {
  const [all, setAll] = useState(false);
  return (
    <section className="stack-sm">
      <h2>
        {title} <span className="count num">{count}</span>
      </h2>
      <ul className="cards">{all ? items : items.slice(0, FEW)}</ul>
      {items.length > FEW && (
        <button className="btn btn-quiet" onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : `Ver las ${count}`}
        </button>
      )}
    </section>
  );
}

function Later({ days, today, card }: { days: { date: string; items: WorkTask[] }[]; today: string; card: (t: WorkTask) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <section className="stack-sm">
      <h2>Próximas</h2>
      {(all ? days : days.slice(0, 3)).map((d) => (
        <div key={d.date}>
          <p className="muted small later-day">{dayLabel(d.date, today)}</p>
          <ul className="cards">{d.items.map(card)}</ul>
        </div>
      ))}
      {days.length > 3 && (
        <button className="btn btn-quiet" onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : 'Ver más días'}
        </button>
      )}
    </section>
  );
}

/** Ejecuta algo que puede fallar y muestra el motivo ahí mismo. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? 'Sin conexión.' : e instanceof Error ? e.message : 'Algo salió mal.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const ON: PushPrefs = { tasks: true, visits: false };

function PushInvite() {
  const { push } = useTekras();
  const { busy, error, run } = useAction();
  if (push) return null;
  const support = pushSupport();
  if (support === 'no') return null;
  return (
    <section className="card stack-sm">
      <div>
        <h2>Entérate al momento</h2>
        <p className="muted">
          {support === 'ok' ? 'Recibe un aviso en el teléfono cuando tu jefe te asigne una tarea.' : 'Para recibir avisos, agrega la app a tu pantalla de inicio: Compartir → Agregar a inicio.'}
        </p>
      </div>
      {support === 'ok' && (
        <button className="btn btn-blue btn-block" disabled={busy} onClick={() => void run(() => setPush(ON))}>
          <BellRing size={20} aria-hidden /> {busy ? 'Activando…' : 'Activar avisos'}
        </button>
      )}
      {error && <Callout tone="warning">{error}</Callout>}
    </section>
  );
}

function Options() {
  const { push } = useTekras();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  const change = (patch: Partial<PushPrefs>) => push && void run(() => setPush({ ...push, ...patch }));
  return (
    <section className="stack-sm">
      <h2>Avisos y conexión</h2>
      <div className="group">
        {push && (
          <>
            <SwitchRow title="Tareas nuevas" hint="Cuando tu jefe te asigna algo." checked={push.tasks} onChange={(tasks) => change({ tasks })} />
            <SwitchRow title="Visitas de tu jefe" hint="Cuando abre el panel de avance." checked={push.visits} onChange={(visits) => change({ visits })} />
            <button className="setting" disabled={busy} onClick={() => void run(testPush).then(setSent)}>
              <BellRing size={20} aria-hidden />
              <span className="grow setting-title">{sent ? 'Aviso enviado' : 'Probar aviso'}</span>
            </button>
          </>
        )}
        <button className="setting" disabled={busy} onClick={() => confirm('¿Desvincular Tekras de este teléfono? También se apagan los avisos.') && void run(unlinkTekras)}>
          <Link2Off size={20} aria-hidden />
          <span className="grow setting-title">Desvincular Tekras</span>
        </button>
      </div>
      {error && <Callout tone="warning">{error}</Callout>}
    </section>
  );
}

function LinkForm() {
  const [key, setKey] = useState('');
  const { busy, error, run } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (key.trim()) void run(() => linkTekras(key));
  };
  return (
    <form className="stack link-form" onSubmit={submit}>
      <div className="ring-stage">
        <Ring>
          <span className="soft">Tekras</span>
        </Ring>
      </div>
      <header className="center">
        <h1>Vincula tu trabajo</h1>
        <p className="muted">Escribe la clave con la que tú entras a avances.tekras.net, no la de tu jefe. Solo se pide una vez.</p>
      </header>
      <input className="input" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Tu clave del panel" aria-label="Tu clave del panel" autoComplete="off" autoCapitalize="none" />
      {error && <Callout tone="warning">{error}</Callout>}
      <button className="btn btn-white btn-big" disabled={busy || !key.trim()}>
        {busy ? 'Vinculando…' : 'Vincular'}
      </button>
    </form>
  );
}
