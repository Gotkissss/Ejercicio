import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { keyFrom } from '../../lib/remote';

const why = (e: unknown) =>
  e instanceof DOMException && e.name === 'NotAllowedError'
    ? 'Falta el permiso de la cámara. Cierra esto, vuelve a tocar Escanear y elige Permitir. Si no te pregunta, actívalo en Ajustes del iPhone → Apps → Safari → Cámara.'
    : 'No se pudo abrir la cámara.';

/** Lee con la cámara el código que muestra Control PC. */
export function Scanner({ onKey, onType, onClose }: { onKey: (key: string) => void; onType: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [other, setOther] = useState(false);
  const found = useRef(onKey);
  found.current = onKey;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    let on = true;
    let timer = 0;
    let stream: MediaStream | undefined;
    const canvas = document.createElement('canvas');
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('sin cámara');
      const [{ default: jsQR }, media] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 } } })]);
      stream = media;
      const v = video.current;
      if (!on || !v) return media.getTracks().forEach((t) => t.stop());
      v.srcObject = media;
      await v.play();
      const look = () => {
        if (!on) return;
        const side = Math.min(v.videoWidth, v.videoHeight);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (side && ctx) {
          // Solo el cuadro del centro, que es lo que se ve en pantalla.
          canvas.width = canvas.height = Math.min(side, 640);
          ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.width);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.width);
          const text = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data;
          const key = text && keyFrom(text);
          if (key) return found.current(key);
          setOther(Boolean(text));
        }
        timer = window.setTimeout(look, 120);
      };
      look();
    };
    start().catch((e: unknown) => on && setError(why(e)));
    return () => {
      on = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="Escanear el código de tu compu">
      <button className="btn-round sheet-x" onClick={onClose} aria-label="Cerrar">
        <X size={22} aria-hidden />
      </button>
      <div className="sheet-in">
        <header className="center">
          <h1>Apunta al código</h1>
          <p className="muted">Está en la ventana de Control PC, en tu compu. Si no la ves, haz doble clic en su ícono, junto al reloj.</p>
        </header>
        <div className="scan">
          <video ref={video} playsInline muted />
          {error && <p>{error}</p>}
        </div>
        <p className="small muted center" role="status">
          {other ? 'Ese código no es el de Control PC.' : ''}
        </p>
        <button className="btn btn-quiet" onClick={onType}>
          Escribir la clave
        </button>
      </div>
    </dialog>
  );
}
