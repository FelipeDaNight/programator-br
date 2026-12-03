/**
 * Cliente do worker Python: fila de pedidos, estado de carregamento e
 * limite de tempo. Um laço infinito não tem como ser interrompido por
 * dentro, então o worker é encerrado e recriado.
 */
import type { PythonOutcome, PythonRequest, PythonResponse } from './protocol';

export type WorkerInbound = { id: number; request: PythonRequest };
export type WorkerOutbound =
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'response'; id: number; response: PythonResponse }
  | { type: 'error'; id: number; message: string };

/** O pedaço da API de Worker que usamos (permite um falso nos testes). */
export interface WorkerLike {
  postMessage: (message: WorkerInbound) => void;
  terminate: () => void;
  onmessage: ((event: { data: WorkerOutbound }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
}

export type PythonStatus = 'loading' | 'ready' | 'failed';

export interface PythonRunner {
  status: () => PythonStatus;
  subscribe: (listener: (status: PythonStatus) => void) => () => void;
  request: (request: PythonRequest) => Promise<PythonOutcome>;
  dispose: () => void;
}

export const DEFAULT_TIMEOUT_MS = 3000;

interface Pending {
  resolve: (outcome: PythonOutcome) => void;
  timer: ReturnType<typeof setTimeout> | null;
  request: PythonRequest;
}

export function createPythonRunner(
  createWorker: () => WorkerLike,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): PythonRunner {
  let status: PythonStatus = 'loading';
  let worker: WorkerLike | null = null;
  let seq = 0;
  /** Um pedido por vez: o Python roda numa thread só. */
  const queue: { id: number; pending: Pending }[] = [];
  let active: { id: number; pending: Pending } | null = null;
  const listeners = new Set<(s: PythonStatus) => void>();

  const setStatus = (next: PythonStatus) => {
    status = next;
    for (const listener of listeners) listener(next);
  };

  const finish = (outcome: PythonOutcome) => {
    if (!active) return;
    if (active.pending.timer) clearTimeout(active.pending.timer);
    active.pending.resolve(outcome);
    active = null;
    pump();
  };

  const spawn = () => {
    worker?.terminate();
    setStatus('loading');
    const w = createWorker();
    worker = w;
    w.onmessage = ({ data }) => {
      if (w !== worker) return;
      switch (data.type) {
        case 'ready':
          setStatus('ready');
          pump();
          break;
        case 'failed':
          setStatus('failed');
          finish({ kind: 'crash', message: data.message });
          for (const item of queue.splice(0))
            item.pending.resolve({ kind: 'crash', message: data.message });
          break;
        case 'response':
          if (active?.id === data.id) finish({ kind: 'done', response: data.response });
          break;
        case 'error':
          if (active?.id === data.id) finish({ kind: 'crash', message: data.message });
          break;
      }
    };
    w.onerror = (event) => {
      if (w !== worker) return;
      setStatus('failed');
      finish({ kind: 'crash', message: event.message ?? 'O Python parou de responder.' });
    };
  };

  function pump() {
    if (active || status !== 'ready' || !worker) return;
    const next = queue.shift();
    if (!next) return;
    active = next;
    // O tempo só conta depois que o Python carregou e o pedido começou.
    next.pending.timer = setTimeout(() => {
      // Primeiro troca o worker, para o próximo da fila não ir para o travado.
      spawn();
      finish({ kind: 'timeout', seconds: timeoutMs / 1000 });
    }, timeoutMs);
    worker.postMessage({ id: next.id, request: next.pending.request });
  }

  spawn();

  return {
    status: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    request: (request) =>
      new Promise<PythonOutcome>((resolve) => {
        if (status === 'failed') spawn();
        seq += 1;
        queue.push({ id: seq, pending: { resolve, timer: null, request } });
        pump();
      }),
    dispose: () => {
      worker?.terminate();
      worker = null;
      for (const item of [...(active ? [active] : []), ...queue.splice(0)]) {
        item.pending.resolve({ kind: 'crash', message: 'Python encerrado.' });
      }
      active = null;
    },
  };
}
