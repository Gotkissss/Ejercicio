import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { search, type InstalledApp, type PcState, type PcWindow } from '../../lib/remote';
import { ask, useRemote } from '../../remoteStore';
import { AppIcon, run } from './tools';

let known: InstalledApp[] = []; // la lista casi no cambia: se muestra la última y se refresca detrás

export function AppsPanel({ pc }: { pc: PcState }) {
  const { status } = useRemote();
  const [apps, setApps] = useState(known);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [opening, setOpening] = useState('');

  useEffect(() => {
    if (status !== 'on') return;
    let live = true;
    ask<InstalledApp[]>('apps', {}, 25_000)
      .then(({ data }) => {
        known = data;
        if (live) setApps(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [status]);

  const launch = async (a: InstalledApp) => {
    setOpening(a.id);
    await run('open', { app: a.id });
    window.setTimeout(() => setOpening(''), 1500);
  };
  const windows = search(pc.windows, q);
  const installed = search(apps, q);

  return (
    <>
      <input className="input control-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar una aplicación" aria-label="Buscar una aplicación" autoCorrect="off" />
      {windows.length > 0 && (
        <section className="stack-sm">
          <h2>
            Abiertas <span className="count num">{windows.length}</span>
          </h2>
          <ul className="cards">
            {windows.map((w) => (
              <WindowRow key={w.h} w={w} open={picked === w.h} onPick={() => setPicked(picked === w.h ? null : w.h)} />
            ))}
          </ul>
        </section>
      )}
      <section className="stack-sm">
        <h2>Abrir</h2>
        {!apps.length ? (
          <p className="muted">Leyendo tus aplicaciones…</p>
        ) : !installed.length ? (
          <p className="muted">Ninguna aplicación se llama así.</p>
        ) : (
          <ul className="app-grid">
            {installed.map((a) => (
              <li key={a.id}>
                <button onClick={() => void launch(a)} disabled={opening === a.id}>
                  <AppIcon id={`a:${a.id}`} />
                  <span>{opening === a.id ? 'Abriendo…' : a.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function WindowRow({ w, open, onPick }: { w: PcWindow; open: boolean; onPick: () => void }) {
  const h = w.h;
  const kill = () => confirm(`¿Forzar el cierre de ${w.name}? Se cierran todas sus ventanas y se pierde lo que no hayas guardado.`) && void run('kill', { h });
  return (
    <li className={`pc-window ${w.front ? 'is-front' : ''}`}>
      <div className="pc-row">
        <button className="pc-pick" onClick={onPick} aria-expanded={open}>
          <AppIcon id={`p:${w.app}`} />
          <span className="grow">
            <h3>{w.name}</h3>
            <span className="pc-title small muted">{w.title}</span>
          </span>
        </button>
        <button className="btn-round" onClick={() => void run('close', { h })} aria-label={`Cerrar ${w.title}`}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {open && (
        <div className="pc-actions">
          <button className="btn" onClick={() => void run('focus', { h })}>
            Traer al frente
          </button>
          <button className="btn" onClick={() => void run('min', { h })} disabled={w.min}>
            Minimizar
          </button>
          <button className="btn vice-delete" onClick={kill}>
            Forzar cierre
          </button>
        </div>
      )}
    </li>
  );
}
