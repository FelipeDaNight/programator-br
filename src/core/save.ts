import { z } from 'zod';

/**
 * Persistência versionada e à prova de falhas.
 *
 * Formato gravado: `{ "version": N, "data": ... }`.
 * - Nunca lança: armazenamento indisponível, JSON corrompido ou dados
 *   inválidos voltam ao padrão, e o texto original é guardado como backup.
 * - `migrations[n]` converte dados da versão n para n + 1.
 */

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveSpec<T> {
  key: string;
  version: number;
  schema: z.ZodType<T>;
  createDefault: () => T;
  migrations?: Readonly<Record<number, (data: unknown) => unknown>>;
}

export type LoadStatus =
  /** Nada salvo ainda. */
  | 'empty'
  | 'loaded'
  | 'migrated'
  /** JSON ilegível ou dados inválidos: voltou ao padrão, original em backup. */
  | 'corrupt'
  /** Save de uma versão mais nova do jogo: voltou ao padrão, original em backup. */
  | 'from_future'
  /** Sem localStorage (modo privado, bloqueado...): progresso só nesta sessão. */
  | 'unavailable';

export interface LoadResult<T> {
  status: LoadStatus;
  value: T;
}

const envelopeSchema = z.object({ version: z.number().int().nonnegative(), data: z.unknown() });

export const backupKey = (key: string) => `${key}.backup`;

function backup(storage: KeyValueStorage, key: string, raw: string): void {
  try {
    storage.setItem(backupKey(key), raw);
  } catch {
    // Sem espaço para o backup: segue sem ele.
  }
}

export function loadSave<T>(storage: KeyValueStorage | null, spec: SaveSpec<T>): LoadResult<T> {
  if (!storage) return { status: 'unavailable', value: spec.createDefault() };

  let raw: string | null;
  try {
    raw = storage.getItem(spec.key);
  } catch {
    return { status: 'unavailable', value: spec.createDefault() };
  }
  if (raw === null) return { status: 'empty', value: spec.createDefault() };

  const corrupt = (): LoadResult<T> => {
    backup(storage, spec.key, raw);
    return { status: 'corrupt', value: spec.createDefault() };
  };

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return corrupt();
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) return corrupt();

  let { version, data } = envelope.data;
  if (version > spec.version) {
    backup(storage, spec.key, raw);
    return { status: 'from_future', value: spec.createDefault() };
  }

  const migrated = version < spec.version;
  try {
    while (version < spec.version) {
      const migrate = spec.migrations?.[version];
      if (!migrate) return corrupt();
      data = migrate(data);
      version += 1;
    }
  } catch {
    return corrupt();
  }

  const parsed = spec.schema.safeParse(data);
  if (!parsed.success) return corrupt();
  return { status: migrated ? 'migrated' : 'loaded', value: parsed.data };
}

/** Grava; devolve false se não conseguiu (sem storage, cota cheia...). */
export function writeSave<T>(
  storage: KeyValueStorage | null,
  spec: SaveSpec<T>,
  value: T,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(spec.key, JSON.stringify({ version: spec.version, data: value }));
    return true;
  } catch {
    return false;
  }
}

/** localStorage do navegador, ou null se inacessível (o próprio acesso pode lançar). */
export function getBrowserStorage(): KeyValueStorage | null {
  try {
    const storage = globalThis.localStorage;
    const probe = '__plantao_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

/** Armazenamento em memória, para testes e como fallback. */
export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}
