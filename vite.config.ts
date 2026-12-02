import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export const aliases = {
  '@sim': fromRoot('./src/sim'),
  '@core': fromRoot('./src/core'),
  '@state': fromRoot('./src/state'),
  '@game': fromRoot('./src/game'),
  '@ui': fromRoot('./src/ui'),
  '@content': fromRoot('./content'),
};

export default defineConfig({
  plugins: [react()],
  resolve: { alias: aliases },
  build: {
    // three.js + R3F sozinhos já passam de 500 kB. Monaco e Pyodide serão
    // carregados sob demanda (import dinâmico), então não entram neste chunk.
    chunkSizeWarningLimit: 1500,
  },
});
