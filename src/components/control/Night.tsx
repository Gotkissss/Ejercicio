import { useEffect, useRef, useState } from 'react';
import { MoonStar, X } from 'lucide-react';
import { alarmLabel, listNames, type NightPlan } from '../../lib/remote';
import { ask } from '../../remoteStore';
import { Callout, Ring, Switch } from '../ui';
import { AppIcon } from './tools';

type Step = { at: 'plan' } | { at: 'closing' } | { at: 'pending'; apps: string[] } | { at: 'done' };

/** «Irme a dormir»: cierra todo menos la alarma y deja la compu en espera. */
export function Night({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, setPlan] = useState<NightPlan | null>(null);
  const [step, setStep] = useState<Step>({ at: 'plan' });
  const [error, setError] = useState('');

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    ask<NightPlan>('night').then(({ data }) => setPlan(data), (e: Error) => setError(e.message));
  }, []);

  const sleep = async (how: { force?: boolean; skip?: boolean } = {}) => {
    setError('');
    setStep({ at: 'closing' });
    try {
      const { data } = await ask<{ pending: string[] }>('sleep', how, 45_000);
      setStep(data.pending.length ? { at: 'pending', apps: data.pending } : { at: 'done' });
    } catch (e) {
      setError((e as Error).message);
      setStep({ at: 'plan' });
    }
  };
  const keep = (app: string, on: boolean) => {
    if (!plan) return;
    setPlan({ ...plan, apps: plan.apps.map((a) => (a.app === app ? { ...a, keep: on } : a)) });
    ask('keep', { app, on }).catch((e: Error) => setError(e.message));
  };

  const alarm = plan && alarmLabel(plan.alarm);
  const closing = plan?.apps.filter((a) => !a.keep) ?? [];

  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="Irme a dormir">
      <button className="btn-round sheet-x" onClick={onClose} aria-label="Cerrar">
        <X size={22} aria-hidden />
      </button>
      <div className="sheet-in">
        <div className="ring-stage vice-ring">
          <button className="ring-btn" onClick={() => void sleep()} disabled={!plan || step.at !== 'plan'}>
            <Ring tone="técnica" pulse={step.at !== 'done'}>
              {step.at === 'closing' ? 'Cerrando…' : <MoonStar size={44} strokeWidth={1.7} aria-hidden />}
              {step.at === 'plan' && <span style={{ marginTop: 8 }}>Dormir</span>}
            </Ring>
          </button>
        </div>
        <header className="center" aria-live="polite">
          <h1>{step.at === 'done' ? 'Buenas noches' : step.at === 'pending' ? 'Falta algo' : alarm ? `Alarma ${alarm}` : plan ? 'Sin alarma' : 'Un momento…'}</h1>
          <p className="muted">
            {step.at === 'done'
              ? `Tu compu quedó en espera.${alarm ? ` La alarma suena ${alarm}` : ''}`
              : step.at === 'pending'
                ? `${listNames(step.apps)} sigue abierto. Quizá tiene algo sin guardar.`
                : 'Cierra todo, incluso lo que está en segundo plano, y deja tu compu en espera.'}
          </p>
        </header>

        {error && <Callout tone="warning">{error}</Callout>}
        {step.at === 'pending' && (
          <div className="stack-sm">
            <button className="btn btn-white btn-big" onClick={() => void sleep({ skip: true })}>
              Dejarlo abierto y dormir
            </button>
            <button className="btn btn-big vice-delete" onClick={() => confirm(`¿Cerrar ${listNames(step.apps)} sin guardar?`) && void sleep({ force: true })}>
              Cerrarlo sin guardar
            </button>
          </div>
        )}
        {plan && step.at === 'plan' && (
          <>
            {!alarm && <Callout tone="warning">HabitGuard no tiene ninguna alarma en las próximas 24 horas: nada te va a despertar.</Callout>}
            {alarm && !plan.habitguard && <Callout tone="warning">HabitGuard está cerrado. Windows lo abrirá a la hora de la alarma, pero es más seguro abrirlo ahora.</Callout>}
            {!plan.plugged && <Callout tone="warning">Tu compu no está conectada a la corriente (batería al {plan.battery} %). Conéctala para que llegue a la alarma.</Callout>}
            <section className="stack-sm">
              <h2>
                Se cierran <span className="count num">{closing.length}</span>
              </h2>
              <p className="small muted">HabitGuard, el sonido y lo que Windows necesita siempre se quedan. Apaga lo que no quieras cerrar; se recuerda para la próxima.</p>
              <div className="group">
                {plan.apps.map((a) => (
                  <div key={a.app} className="setting" onClick={() => keep(a.app, !a.keep)} role="presentation">
                    <AppIcon id={`p:${a.app}`} />
                    <span className="grow">
                      <span className="setting-title">{a.name}</span>
                      <span className="setting-hint">
                        {a.win ? 'Abierto' : 'En segundo plano'} · {a.mb} MB
                      </span>
                    </span>
                    <span onClick={(e) => e.stopPropagation()}>
                      <Switch checked={!a.keep} onChange={(v) => keep(a.app, !v)} label={`Cerrar ${a.name}`} />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </dialog>
  );
}
