import { useRef, useState } from 'react';
import { BellRing, Download, Smartphone, Trash2, Upload } from 'lucide-react';
import { useStore } from '../store';
import { defaultData, exportJson, parseImport } from '../lib/storage';
import { cue, setFeedbackPrefs, unlockAudio } from '../lib/feedback';
import type { Settings } from '../lib/types';
import { localDate } from '../lib/units';
import { Callout, SwitchRow } from '../components/ui';

export function SettingsScreen() {
  const { data, update, week } = useStore();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => update((d) => ({ ...d, settings: { ...d.settings, [key]: value } }));

  const doExport = () => {
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mi-rutina-respaldo-${localDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ tone: 'success', text: 'Respaldo descargado.' });
  };

  const doImport = async (file: File) => {
    try {
      const imported = parseImport(await file.text());
      if (!confirm(`Se reemplazarán tus datos por el respaldo (${imported.workouts.length} sesiones de gym, ${imported.swims.length} de natación). ¿Continuar?`)) return;
      update(() => imported);
      setMsg({ tone: 'success', text: 'Respaldo importado correctamente.' });
    } catch (e) {
      setMsg({ tone: 'warning', text: e instanceof Error ? e.message : 'No se pudo importar el archivo.' });
    }
  };

  const doReset = () => {
    if (!confirm('¿Borrar TODOS los datos de este dispositivo? Exporta un respaldo antes si lo quieres conservar.')) return;
    if (!confirm('Esta acción no se puede deshacer. ¿Seguro?')) return;
    update(() => defaultData());
    setMsg({ tone: 'success', text: 'Datos borrados.' });
  };

  return (
    <div className="stack">
      <h1>Ajustes</h1>

      <section className="stack-sm">
        <h2>Unidad de peso</h2>
      <div className="stack-sm">
        <div className="seg" role="radiogroup" aria-label="Unidad de peso">
          {(['kg', 'lb'] as const).map((u) => (
            <button key={u} role="radio" aria-checked={s.unit === u} className={s.unit === u ? 'active' : ''} onClick={() => set('unit', u)}>
              {u === 'kg' ? 'Kilogramos (kg)' : 'Libras (lb)'}
            </button>
          ))}
        </div>
        <p className="small muted">
          Los pesos se guardan en kg; cambiar de unidad solo convierte lo que ves.
        </p>
      </div>

      </section>
      <section className="stack-sm">
        <h2>Avisos</h2>
      <div className="group">
        <SwitchRow title="Sonido" hint="Beep al terminar descansos y tramos." checked={s.sound} onChange={(v) => set('sound', v)} />
        <SwitchRow title="Vibración" hint="No disponible en iPhone (limitación de iOS)." checked={s.vibration} onChange={(v) => set('vibration', v)} />
        <button
          className="setting"
          onClick={() => {
            unlockAudio();
            setFeedbackPrefs(s);
            cue('end');
          }}
        >
          <BellRing size={20} />
          <span className="grow setting-title">Probar aviso</span>
        </button>
      </div>

      </section>
      <section className="stack-sm">
        <h2>Entrenamiento</h2>
      <div className="group">
        <SwitchRow title="Transición entre ejercicios" hint="Temporizador de 2 min al cambiar de ejercicio." checked={s.transitionTimer} onChange={(v) => set('transitionTimer', v)} />
        <SwitchRow title="Cinturón de nado estático" hint='Cambia "en óvalo" por "atado al cinturón".' checked={s.swimBelt} onChange={(v) => set('swimBelt', v)} />
        <label className="setting">
          <span className="grow">
            <span className="setting-title">Inicio del programa</span>
            <span className="setting-hint">Hoy es la semana {week}. Adaptación: semanas 1–2; descarga tras cada 8.</span>
          </span>
          <input type="date" className="input num" value={s.programStart} max={localDate()} onChange={(e) => e.target.value && set('programStart', e.target.value)} />
        </label>
      </div>

      </section>
      <section className="stack-sm">
        <h2>Datos</h2>
      <div className="group">
        <button className="setting" onClick={doExport}>
          <Download size={20} />
          <span className="grow">
            <span className="setting-title">Exportar respaldo</span>
            <span className="setting-hint">Descarga un archivo JSON con todo tu historial.</span>
          </span>
        </button>
        <button className="setting" onClick={() => fileRef.current?.click()}>
          <Upload size={20} />
          <span className="grow">
            <span className="setting-title">Importar respaldo</span>
            <span className="setting-hint">Reemplaza los datos de este dispositivo.</span>
          </span>
        </button>
        <button className="setting danger" onClick={doReset}>
          <Trash2 size={20} />
          <span className="grow setting-title">Borrar todos los datos</span>
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void doImport(f);
          e.target.value = '';
        }}
      />
      {msg && (
        <div role="status">
          <Callout tone={msg.tone}>{msg.text}</Callout>
        </div>
      )}
      <p className="small muted">Tus entrenamientos y contadores se guardan solo en este dispositivo: exporta un respaldo de vez en cuando. Los hábitos y el horario se guardan en Notion.</p>

      </section>
      <section className="stack-sm">
        <h2>Instalar en el celular</h2>
      <div className="group">
        <div className="setting static">
          <Smartphone size={20} />
          <span className="grow">
            <span className="setting-title">Android (Chrome)</span>
            <span className="setting-hint">Menú ⋮ → "Instalar app".</span>
          </span>
        </div>
        <div className="setting static">
          <Smartphone size={20} />
          <span className="grow">
            <span className="setting-title">iPhone (Safari)</span>
            <span className="setting-hint">Compartir → "Agregar a inicio".</span>
          </span>
        </div>
      </div>
      </section>
    </div>
  );
}
