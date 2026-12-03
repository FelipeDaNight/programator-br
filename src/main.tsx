import { gameStore } from '@state/gameStore';
import { manualStore } from '@state/manualStore';
import { missionStore } from '@state/missionStore';
import { progressStore } from '@state/progressStore';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado em index.html');
}

if (import.meta.env.DEV) {
  // Só em desenvolvimento: stores à mão no console do navegador (window.__plantao).
  Object.assign(window, { __plantao: { gameStore, manualStore, missionStore, progressStore } });
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
