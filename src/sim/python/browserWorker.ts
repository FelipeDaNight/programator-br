/** Fora do index: usa a API Worker do navegador (o script de validação roda no Node). */
import type { WorkerLike } from './client';

/** Cria o worker Python do navegador (o Vite empacota worker.ts à parte). */
export function createBrowserPythonWorker(): WorkerLike {
  return new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
}
