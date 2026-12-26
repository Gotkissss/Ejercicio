import type { AppData, Settings } from './types';
import { localDate } from './units';
import { isVice } from './vices';

/**
 * Almacenamiento local en el dispositivo: IndexedDB (con respaldo en
 * localStorage si IndexedDB no está disponible). Nada sale del teléfono.
 */

const DB_NAME = 'mi-rutina';
const STORE = 'kv';
const KEY = 'app-data';
const LS_KEY = 'mi-rutina:app-data';

export function defaultSettings(): Settings {
  return {
    unit: 'kg',
    sound: true,
    vibration: true,
    transitionTimer: true,
    swimBelt: false,
    programStart: localDate(),
  };
}

export function defaultData(): AppData {
  return { version: 1, settings: defaultSettings(), vices: [], workouts: [], swims: [], activeGym: null, activeSwim: null };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB no disponible'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbPromise.catch(() => (dbPromise = null));
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function lsGet(): AppData | undefined {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as AppData) : undefined;
  } catch {
    return undefined;
  }
}

function lsSet(data: AppData) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch {
    /* sin espacio o bloqueado: no hay más que hacer */
  }
}

/** Mezcla datos guardados con los valores por defecto (por si se agregan ajustes nuevos). */
export function normalize(raw: Partial<AppData> | undefined): AppData {
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    vices: Array.isArray(raw.vices) ? raw.vices.filter(isVice) : [],
    workouts: Array.isArray(raw.workouts) ? raw.workouts : [],
    swims: Array.isArray(raw.swims) ? raw.swims : [],
    activeGym: raw.activeGym ?? null,
    activeSwim: raw.activeSwim ?? null,
  };
}

export async function loadData(): Promise<AppData> {
  try {
    const data = await idbGet<AppData>(KEY);
    if (data) return normalize(data);
    // Migración/respaldo: si hubo datos en localStorage, úsalos.
    return normalize(lsGet());
  } catch {
    return normalize(lsGet());
  }
}

export async function saveData(data: AppData): Promise<void> {
  try {
    await idbSet(KEY, data);
  } catch {
    lsSet(data);
  }
}

// ---------- Exportar / importar ----------

export function exportJson(data: AppData): string {
  return JSON.stringify({ app: 'mi-rutina', exportedAt: new Date().toISOString(), ...data, activeGym: null, activeSwim: null }, null, 2);
}

/** Valida un respaldo. Lanza un Error con mensaje en español si no es válido. */
export function parseImport(text: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('El archivo no tiene el formato esperado.');
  const obj = parsed as Partial<AppData> & { app?: string };
  if (obj.version !== 1 || !Array.isArray(obj.workouts) || !Array.isArray(obj.swims)) {
    throw new Error('Este archivo no parece un respaldo de Mi Rutina.');
  }
  for (const w of obj.workouts) {
    if (!w || typeof w.id !== 'string' || !Array.isArray(w.sets) || typeof w.startedAt !== 'number') {
      throw new Error('El respaldo tiene sesiones de gym dañadas.');
    }
  }
  return normalize({ ...obj, activeGym: null, activeSwim: null });
}
