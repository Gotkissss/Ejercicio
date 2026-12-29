import { useCallback, useEffect, useState } from 'react';
import { BriefcaseBusiness, Dumbbell, MonitorSmartphone, SunMedium, type LucideIcon } from 'lucide-react';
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
import { Seg } from './components/ui';
import { Vices } from './components/Vices';
import { unlockAudio } from './lib/feedback';
import { keyFrom } from './lib/remote';
import { habitMarks } from './habitsStore';
import { pair } from './remoteStore';
import { scheduleMarks } from './scheduleStore';
import { syncTekras, useTekras, useTekrasSync } from './tekrasStore';
import { unseen } from './lib/tekras';

type Tab = 'train' | 'day' | 'tekras' | 'pc';
type Mode = { kind: 'gym' | 'swim'; sessionId: string; start: boolean } | null;

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'train', label: 'Entreno', icon: Dumbbell },
  { id: 'day', label: 'Mi día', icon: SunMedium },
  { id: 'tekras', label: 'Tekras', icon: BriefcaseBusiness },
  { id: 'pc', label: 'Compu', icon: MonitorSmartphone },
];
const TRAIN = [
  ['routine', 'Rutina'],
  ['progress', 'Progreso'],
  ['settings', 'Ajustes'],
] as const;
const DAY = [
  ['schedule', 'Horario'],
  ['habits', 'Hábitos'],
  ['vices', 'Vicios'],
] as const;

/** Al tocar un aviso con la app cerrada se abre con ?ir=tekras; el QR de Control PC trae #control=clave. */
function firstTab(): Tab {
  const tekras = new URLSearchParams(window.location.search).get('ir') === 'tekras';
  const key = window.location.hash.startsWith('#control=') && keyFrom(window.location.href);
  if (!tekras && !key) return 'train';
  window.history.replaceState(null, '', '/');
  if (!key) return 'tekras';
  pair(key);
  return 'pc';
}

function Shell() {
  const [tab, setTab] = useState<Tab>(firstTab);
  const [train, setTrain] = useState<(typeof TRAIN)[number][0]>('routine');
  const [day, setDay] = useState<(typeof DAY)[number][0]>('schedule');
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
  }, [tab, train, day, mode]);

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

  // Tocar la sección en la que ya estás vuelve a su primera pantalla.
  const go = (id: Tab) => {
    if (id === tab && id === 'train') setTrain('routine');
    if (id === tab && id === 'day') setDay('schedule');
    setTab(id);
  };

  return (
    <div className="app">
      <main className="page">
        {tab === 'train' && (
          <>
            <Seg items={TRAIN} value={train} onChange={setTrain} label="Entreno" />
            <div className="section">
              {train === 'routine' && (
                <TodayScreen onGym={(sessionId, start) => open({ kind: 'gym', sessionId, start })} onSwim={(sessionId, start) => open({ kind: 'swim', sessionId, start })} />
              )}
              {train === 'progress' && <ProgressScreen />}
              {train === 'settings' && <SettingsScreen />}
            </div>
          </>
        )}
        {tab === 'day' && (
          <>
            <Seg items={DAY} value={day} onChange={setDay} label="Mi día" />
            <div className="section">
              {day === 'schedule' && <ScheduleScreen />}
              {day === 'habits' && <HabitsScreen />}
              {day === 'vices' && <Vices />}
            </div>
          </>
        )}
        {tab === 'tekras' && <TekrasScreen />}
        {tab === 'pc' && <ControlScreen />}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        <div className="tabbar-inner">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => go(id)} aria-label={id === 'tekras' && news ? `${label}: tareas nuevas` : undefined} aria-current={tab === id ? 'page' : undefined}>
              <span className={`tab-icon ${id === 'tekras' && news ? 'has-news' : ''}`}>
                <Icon size={25} strokeWidth={tab === id ? 2.2 : 1.8} aria-hidden />
              </span>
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
