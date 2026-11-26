import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { setFeedbackPrefs } from './lib/feedback';
import { loadData, saveData } from './lib/storage';
import type { AppData } from './lib/types';
import { localDate } from './lib/units';
import { weekNumber } from './lib/progression';

interface Store {
  data: AppData;
  update: (fn: (d: AppData) => AppData) => void;
  /** Semana actual del programa. */
  week: number;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    loadData().then((d) => {
      loaded.current = true;
      setData(d);
    });
  }, []);

  useEffect(() => {
    if (!data || !loaded.current) return;
    void saveData(data);
    setFeedbackPrefs(data.settings);
  }, [data]);

  const update = useCallback((fn: (d: AppData) => AppData) => {
    setData((prev) => (prev ? fn(prev) : prev));
  }, []);

  if (!data) {
    return <div className="loading">Cargando…</div>;
  }

  const week = weekNumber(data.settings.programStart, localDate());
  return <Ctx.Provider value={{ data, update, week }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fuera de StoreProvider');
  return s;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
