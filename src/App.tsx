import { useCallback, useEffect, useState } from 'react';
import { ChartNoAxesColumn, CircleCheckBig, Dumbbell, LayoutGrid, type LucideIcon } from 'lucide-react';
import { StoreProvider } from './store';
import { TodayScreen } from './screens/TodayScreen';
import { GymScreen } from './screens/GymScreen';
import { SwimScreen } from './screens/SwimScreen';
import { HabitsScreen } from './screens/HabitsScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { unlockAudio } from './lib/feedback';
import { flushHabits } from './habitsStore';

type Tab = 'today' | 'habits' | 'progress' | 'settings';
type Mode = { kind: 'gym' | 'swim'; sessionId: string; start: boolean } | null;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'today', label: 'Entrenamiento', icon: Dumbbell },
  { id: 'habits', label: 'Hábitos', icon: CircleCheckBig },
  { id: 'progress', label: 'Progreso', icon: ChartNoAxesColumn },
  { id: 'settings', label: 'Ajustes', icon: LayoutGrid },
];

function Shell() {
  const [tab, setTab] = useState<Tab>('today');
  const [mode, setMode] = useState<Mode>(null);

  useEffect(flushHabits, []);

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
        {tab === 'habits' && <HabitsScreen />}
        {tab === 'progress' && <ProgressScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        <div className="tabbar-inner">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)} aria-label={label} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={27} strokeWidth={tab === id ? 2.3 : 1.9} aria-hidden />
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
