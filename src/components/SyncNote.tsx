import { CloudOff, CloudUpload } from 'lucide-react';
import type { MarksStatus } from '../lib/marks';
import { Callout } from './ui';

/** Aviso solo cuando hace falta: sin conexión, cambios por subir o algo por configurar. */
export function SyncNote({ status, message, waiting, onRetry }: { status: MarksStatus; message: string; waiting: number; onRetry: () => void }) {
  if (status === 'no-token' || status === 'no-password') {
    return (
      <div className="habits-note">
        <Callout tone="warning">
          {status === 'no-token' ? (
            <>Falta conectar Notion: agrega la variable <strong>NOTION_TOKEN</strong> en Railway.</>
          ) : (
            <>Para proteger tu Notion hace falta contraseña: agrega <strong>APP_USER</strong> y <strong>APP_PASSWORD</strong> en Railway.</>
          )}
        </Callout>
      </div>
    );
  }
  if (status !== 'offline' && status !== 'error' && status !== 'login') return null;
  const Icon = waiting ? CloudUpload : CloudOff;
  const pending = waiting === 1 ? '1 cambio por subir' : `${waiting} cambios por subir`;
  return (
    <button className="habits-sync" onClick={() => (status === 'login' ? window.location.reload() : onRetry())} aria-live="polite">
      <Icon size={18} aria-hidden />
      <span className="grow">
        {status === 'offline' ? 'Sin conexión' : message.replace(/\.$/, '')}
        {waiting > 0 && `. ${pending}`}
      </span>
      <span className="habits-retry">{status === 'login' ? 'Entrar' : 'Reintentar'}</span>
    </button>
  );
}
