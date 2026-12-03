/// <reference lib="webworker" />
/**
 * Web Worker do Python. O Pyodide vem de public/pyodide (copiado de
 * node_modules no `npm install`), fora do bundle.
 */
import { createPythonEngine, type PythonEngine, type PyodideLike } from './engine';
import type { WorkerInbound, WorkerOutbound } from './client';

declare const self: DedicatedWorkerGlobalScope;

const post = (message: WorkerOutbound) => {
  self.postMessage(message);
};

async function start(): Promise<PythonEngine> {
  const indexURL = new URL(`${import.meta.env.BASE_URL}pyodide/`, self.location.origin).href;
  const module = (await import(
    /* @vite-ignore */ `${indexURL}pyodide.mjs`
  )) as typeof import('pyodide');
  const pyodide = await module.loadPyodide({ indexURL });
  // `globals` é um PyProxy de dict: tem `get`, mas o tipo genérico não declara.
  return createPythonEngine(pyodide as unknown as PyodideLike);
}

const ready = start();
ready.then(
  () => {
    post({ type: 'ready' });
  },
  (error: unknown) => {
    post({ type: 'failed', message: String(error) });
  },
);

self.onmessage = (event: MessageEvent<WorkerInbound>) => {
  const { id, request } = event.data;
  ready.then(
    (engine) => {
      try {
        post({ type: 'response', id, response: engine.handle(request) });
      } catch (error) {
        post({ type: 'error', id, message: String(error) });
      }
    },
    (error: unknown) => {
      post({ type: 'error', id, message: String(error) });
    },
  );
};
