import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPythonRunner,
  type WorkerInbound,
  type WorkerLike,
  type WorkerOutbound,
} from './client';

/** Worker falso: responde quando o teste mandar. */
class FakeWorker implements WorkerLike {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: WorkerOutbound }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  received: WorkerInbound[] = [];
  terminated = false;
  constructor() {
    FakeWorker.instances.push(this);
  }
  postMessage(message: WorkerInbound) {
    this.received.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: WorkerOutbound) {
    this.onmessage?.({ data });
  }
}

const response = { stdout: 'oi\n', error: null, results: [] };

beforeEach(() => {
  FakeWorker.instances = [];
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('cliente do Python', () => {
  it('espera o Python carregar e entrega a resposta', async () => {
    const runner = createPythonRunner(() => new FakeWorker(), 3000);
    const worker = FakeWorker.instances[0];
    const promise = runner.request({ type: 'run', code: 'print("oi")' });
    expect(worker?.received).toEqual([]);
    expect(runner.status()).toBe('loading');

    worker?.emit({ type: 'ready' });
    expect(runner.status()).toBe('ready');
    const id = worker?.received[0]?.id ?? -1;
    worker?.emit({ type: 'response', id, response });
    await expect(promise).resolves.toEqual({ kind: 'done', response });
  });

  it('o tempo de carregar não conta para o limite', async () => {
    const runner = createPythonRunner(() => new FakeWorker(), 3000);
    const promise = runner.request({ type: 'run', code: '' });
    vi.advanceTimersByTime(10_000);
    const worker = FakeWorker.instances[0];
    worker?.emit({ type: 'ready' });
    worker?.emit({ type: 'response', id: worker.received[0]?.id ?? -1, response });
    await expect(promise).resolves.toMatchObject({ kind: 'done' });
  });

  it('laço infinito: estoura o tempo, encerra o worker e cria outro', async () => {
    const runner = createPythonRunner(() => new FakeWorker(), 3000);
    FakeWorker.instances[0]?.emit({ type: 'ready' });
    const looping = runner.request({ type: 'run', code: 'while True: pass' });
    const waiting = runner.request({ type: 'run', code: 'print(1)' });

    vi.advanceTimersByTime(3000);
    await expect(looping).resolves.toEqual({ kind: 'timeout', seconds: 3 });
    expect(FakeWorker.instances[0]?.terminated).toBe(true);
    expect(runner.status()).toBe('loading');

    // O próximo pedido roda no worker novo.
    const fresh = FakeWorker.instances[1];
    fresh?.emit({ type: 'ready' });
    fresh?.emit({ type: 'response', id: fresh.received[0]?.id ?? -1, response });
    await expect(waiting).resolves.toMatchObject({ kind: 'done' });
  });

  it('falha ao carregar o Python', async () => {
    const runner = createPythonRunner(() => new FakeWorker(), 3000);
    const promise = runner.request({ type: 'run', code: '' });
    FakeWorker.instances[0]?.emit({ type: 'failed', message: 'sem rede' });
    await expect(promise).resolves.toEqual({ kind: 'crash', message: 'sem rede' });
    expect(runner.status()).toBe('failed');
  });

  it('avisa quem acompanha o estado', () => {
    const runner = createPythonRunner(() => new FakeWorker(), 3000);
    const seen: string[] = [];
    runner.subscribe((s) => seen.push(s));
    FakeWorker.instances[0]?.emit({ type: 'ready' });
    expect(seen).toEqual(['ready']);
  });
});
