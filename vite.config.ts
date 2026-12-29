import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Genera dist/sw.js a partir de sw/sw.js, inyectando la lista de archivos del
 * build para precachearlos (así la app funciona sin internet desde la 1.ª visita).
 */
function serviceWorker(): Plugin {
  return {
    name: 'mi-rutina-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html');
      const icons = readdirSync(resolve(__dirname, 'public/icons')).map((f) => `/icons/${f}`);
      const precache = ['/', '/manifest.webmanifest', '/icon.svg', ...icons, ...built.map((f) => `/${f}`)];
      const version = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 10);
      const template = readFileSync(resolve(__dirname, 'sw/sw.js'), 'utf8');
      const source = template
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__VERSION__', version);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: {
    proxy: { '/api': 'http://localhost:3000', '/remote': { target: 'ws://localhost:3000', ws: true } },
  },
});
