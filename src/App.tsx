import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ChartLine, Dumbbell, Settings, type LucideIcon } from 'lucide-react';
import { StoreProvider, useStore } from './store';
import { TodayScreen } from './screens/TodayScreen';
import { GymScreen } from './screens/GymScreen';
import { SwimScreen } from './screens/SwimScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { unlockAudio } from './lib/feedback';
import { isAdaptationWeek, isDeloadWeek } from './lib/progression';

type Tab = 'today' | 'progress' | 'settings';
type Mode = { kind: 'gym'; sessionId: string } | { kind: 'swim'; sessionId: string } | null;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Hoy', icon: CalendarDays },
  { id: 'progress', label: 'Progreso', icon: ChartLine },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

function AppBar() {
  const { week } = useStore();
  const phase = isAdaptationWeek(week) ? 'Adaptación' : isDeloadWeek(week) ? 'Descarga' : null;
  return (
    <header className="appbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>
          <Dumbbell size={18} strokeWidth={2.25} />
        </span>
        Mi Rutina
      </div>
      <span className={`pill ${phase ? 'pill-warning' : 'pill-primary'}`}>
        Semana {week}
        {phase ? ` · ${phase}` : ''}
      </span>
    </header>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>('today');
  const [mode, setMode] = useState<Mode>(null);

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

  if (mode?.kind === 'gym') return <GymScreen sessionId={mode.sessionId} onExit={close} />;
  if (mode?.kind === 'swim') return <SwimScreen sessionId={mode.sessionId} onExit={close} />;

  return (
    <div className="app">
      <main className="page">
        <AppBar />
        {tab === 'today' && (
          <TodayScreen onStartGym={(sessionId) => open({ kind: 'gym', sessionId })} onStartSwim={(sessionId) => open({ kind: 'swim', sessionId })} />
        )}
        {tab === 'progress' && <ProgressScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        <div className="tabbar-inner">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={22} strokeWidth={tab === id ? 2.25 : 1.75} aria-hidden />
              {label}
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
