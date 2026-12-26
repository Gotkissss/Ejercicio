import { api } from './api';

export interface PushPrefs {
  tasks: boolean;
  visits: boolean;
}

/** 'install': en iPhone los avisos solo existen con la app en la pantalla de inicio. */
export type PushSupport = 'ok' | 'install' | 'no';

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && !window.matchMedia('(display-mode: standalone)').matches ? 'install' : 'no';
}

const toBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function registration(): Promise<ServiceWorkerRegistration> {
  const wait = new Promise<never>((_, no) => setTimeout(() => no(new Error('La app aún se está preparando. Ciérrala, ábrela y prueba otra vez.')), 8000));
  return Promise.race([navigator.serviceWorker.ready, wait]);
}

async function current(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

const save = async (sub: PushSubscription, prefs: PushPrefs) => (await api<{ prefs: PushPrefs }>('/api/tekras/push/save', 'POST', { subscription: sub.toJSON(), prefs })).prefs;

/** Pide permiso y registra este teléfono. Debe llamarse directo desde un toque. */
export async function enablePush(serverKey: string, prefs: PushPrefs): Promise<PushPrefs> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Los avisos están bloqueados. Actívalos en Ajustes → Notificaciones → Mi Rutina.');
  }
  const reg = await registration();
  const options = { userVisibleOnly: true, applicationServerKey: toBytes(serverKey) };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch {
    // Quedaba un registro con otra llave: se reemplaza.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  return save(sub, prefs);
}

/** Avisos activos en este teléfono. Si el panel perdió el registro, lo repone. */
export async function readPush(remembered: PushPrefs | null): Promise<PushPrefs | null> {
  const sub = await current();
  if (!sub) return null;
  const { prefs } = await api<{ prefs: PushPrefs | null }>('/api/tekras/push/prefs', 'POST', { endpoint: sub.endpoint });
  return prefs ?? (remembered ? save(sub, remembered) : null);
}

export async function changePush(prefs: PushPrefs): Promise<PushPrefs | null> {
  const sub = await current();
  return sub && save(sub, prefs);
}

export async function disablePush(): Promise<string | undefined> {
  const sub = await current().catch(() => null);
  await sub?.unsubscribe().catch(() => {});
  return sub?.endpoint;
}

export async function testPush(): Promise<void> {
  const sub = await current();
  if (!sub) throw new Error('Activa los avisos primero.');
  await api('/api/tekras/push/test', 'POST', { endpoint: sub.endpoint });
}

export async function clearNotifications() {
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  await nav.clearAppBadge?.().catch(() => {});
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  (await reg?.getNotifications().catch(() => []))?.forEach((n) => n.close());
}
