import { useCallback, useEffect, useState } from 'react';
import { BriefcaseBusiness, CalendarClock, ChartNoAxesColumn, CircleCheckBig, Dumbbell, LayoutGrid, MonitorSmartphone, type LucideIcon } from 'lucide-react';
import { StoreProvider } from './store';
import { TodayScreen } from './screens/TodayScreen';
import { GymScreen } from './screens/GymScreen';
import { SwimScreen } from './screens/SwimScreen';
import { HabitsScreen } from './screens/HabitsScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { TekrasScreen } from './screens/TekrasScreen';
import { ControlScreen } from './screens/ControlScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { unlockAudio } from './lib/feedback';
import { habitMarks } from './habitsStore';
import { scheduleMarks } from './scheduleStore';
import { syncTekras, useTekras, useTekrasSync } from './tekrasStore';
import { unseen } from './lib/tekras';

type Tab = 'today' | 'schedule' | 'habits' | 'tekras' | 'control' | 'progress' | 'settings';
type Mode = { kind: 'gym' | 'swim'; sessionId: string; start: boolean } | null;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Entrenamiento', icon: Dumbbell },
  { id: 'schedule', label: 'Horario', icon: CalendarClock },
  { id: 'habits', label: 'Hábitos', icon: CircleCheckBig },
  { id: 'tekras', label: 'Tekras', icon: BriefcaseBusiness },
  { id: 'control', label: 'Control de la compu', icon: MonitorSmartphone },
  { id: 'progress', label: 'Progreso', icon: ChartNoAxesColumn },
  { id: 'settings', label: 'Ajustes', icon: LayoutGrid },
];

/** Al tocar un aviso con la app cerrada, se abre con ?ir=tekras. */
function firstTab(): Tab {
  if (new URLSearchParams(window.location.search).get('ir') !== 'tekras') return 'today';
  window.history.replaceState(null, '', '/');
  return 'tekras';
}

function Shell() {
  const [tab, setTab] = useState<Tab>(firstTab);
  const [mode, setMode] = useState<Mode>(null);

  useEffect(() => {
    habitMarks.flushPending();
    scheduleMarks.flushPending();
  }, []);
  useTekrasSync();
  const work = useTekras();
  const news = tab !== 'tekras' && unseen(work.tasks, work.seenAt).length > 0;

  // Al tocar un aviso con la app ya abierta.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.ir !== 'tekras') return;
      setTab('tekras');
      void syncTekras(true);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);

  // Cada pantalla nueva empieza arriba.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, mode]);

  // El botón "atrás" del celular sale del modo entrenamiento en vez de cerrar la app.
  useEffect(() => {
    const onPop = () => setMode(null);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const open = useCallback((m: NonNullable<Mode>) => {
    unlockAudio();
    window.history.pushState({ mode: m.kind }, '');
    setMode(m);
  }, []);

  const close = useCallback(() => {
    if (window.history.state?.mode) window.history.back();
    else setMode(null);
  }, []);

  if (mode?.kind === 'gym') return <GymScreen sessionId={mode.sessionId} start={mode.start} onExit={close} />;
  if (mode?.kind === 'swim') return <SwimScreen sessionId={mode.sessionId} start={mode.start} onExit={close} />;

  return (
    <div className="app">
      <main className="page">
        {tab === 'today' && (
          <TodayScreen onGym={(sessionId, start) => open({ kind: 'gym', sessionId, start })} onSwim={(sessionId, start) => open({ kind: 'swim', sessionId, start })} />
        )}
        {tab === 'schedule' && <ScheduleScreen />}
        {tab === 'habits' && <HabitsScreen />}
        {tab === 'tekras' && <TekrasScreen />}
        {tab === 'control' && <ControlScreen />}
        {tab === 'progress' && <ProgressScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        <div className="tabbar-inner">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} aria-label={id === 'tekras' && news ? `${label}: tareas nuevas` : label} aria-current={tab === id ? 'page' : undefined}>
              <span className={id === 'tekras' && news ? 'has-news' : ''}>
                <Icon size={27} strokeWidth={tab === id ? 2.3 : 1.9} aria-hidden />
              </span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
