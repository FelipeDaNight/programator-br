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
    // O chunk da cena 3D (carregado sob demanda) tem ~3,2 MB: three.js + o WASM do
    // Rapier embutido em base64 (~2 MB). Monaco e Pyodide também serão sob demanda.
    chunkSizeWarningLimit: 3500,
  },
});
