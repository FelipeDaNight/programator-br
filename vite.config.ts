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
  // Workers como módulos ES (o worker do Python importa o Pyodide de public/pyodide).
  worker: { format: 'es' },
  build: {
    // O chunk da cena 3D (carregado sob demanda) tem ~3,2 MB: three.js + o WASM do
    // Rapier embutido em base64 (~2 MB). O Monaco também é sob demanda, e o Pyodide
    // fica fora do bundle (public/pyodide, copiado de node_modules).
    chunkSizeWarningLimit: 3500,
  },
});
