import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  backupKey,
  createMemoryStorage,
  loadSave,
  writeSave,
  type KeyValueStorage,
  type SaveSpec,
} from './save';
import { defaultSettings, matchesShortcut, settingsSaveSpec } from './saveSpecs';

interface V2 {
  xp: number;
  name: string;
}

const spec: SaveSpec<V2> = {
  key: 'teste',
  version: 2,
  schema: z.object({ xp: z.number(), name: z.string() }),
  createDefault: () => ({ xp: 0, name: 'novo' }),
  migrations: {
    // v0 guardava só o número; v1 chamava o campo de "pontos".
    0: (data) => ({ pontos: data }),
    1: (data) => ({ xp: (data as { pontos: number }).pontos, name: 'migrado' }),
  },
};

const stored = (version: number, data: unknown) => JSON.stringify({ version, data });

describe('loadSave', () => {
  it('sem nada salvo, devolve o padrão', () => {
    expect(loadSave(createMemoryStorage(), spec)).toEqual({
      status: 'empty',
      value: { xp: 0, name: 'novo' },
    });
  });

  it('ida e volta com writeSave', () => {
    const storage = createMemoryStorage();
    expect(writeSave(storage, spec, { xp: 42, name: 'Felipe' })).toBe(true);
    expect(loadSave(storage, spec)).toEqual({
      status: 'loaded',
      value: { xp: 42, name: 'Felipe' },
    });
  });

  it('aplica as migrações em cadeia (v0 → v1 → v2)', () => {
    const storage = createMemoryStorage({ teste: stored(0, 150) });
    expect(loadSave(storage, spec)).toEqual({
      status: 'migrated',
      value: { xp: 150, name: 'migrado' },
    });
  });

  it.each([
    ['JSON quebrado', '{nao é json'],
    ['sem envelope', JSON.stringify({ xp: 1 })],
    ['dados inválidos', stored(2, { xp: 'muito' })],
    ['migração que lança', stored(1, null)],
  ])('%s: volta ao padrão e guarda backup do original', (_, raw) => {
    const storage = createMemoryStorage({ teste: raw });
    const result = loadSave(storage, spec);
    expect(result.status).toBe('corrupt');
    expect(result.value).toEqual(spec.createDefault());
    expect(storage.getItem(backupKey('teste'))).toBe(raw);
  });

  it('falta de migração para uma versão antiga conta como corrompido', () => {
    const noMigrations = { ...spec, migrations: {} };
    const storage = createMemoryStorage({ teste: stored(1, { pontos: 3 }) });
    expect(loadSave(storage, noMigrations).status).toBe('corrupt');
  });

  it('save de versão mais nova: não tenta ler, guarda backup', () => {
    const raw = stored(9, { qualquer: true });
    const storage = createMemoryStorage({ teste: raw });
    expect(loadSave(storage, spec).status).toBe('from_future');
    expect(storage.getItem(backupKey('teste'))).toBe(raw);
  });

  it('storage ausente ou que lança não derruba o jogo', () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(loadSave(null, spec).status).toBe('unavailable');
    expect(loadSave(broken, spec).status).toBe('unavailable');
    expect(writeSave(null, spec, { xp: 1, name: 'x' })).toBe(false);
    expect(writeSave(broken, spec, { xp: 1, name: 'x' })).toBe(false);
  });
});

describe('configurações', () => {
  it('padrão: FOV 75, sensibilidade 1, sair com Alt+Q', () => {
    const settings = defaultSettings();
    expect(settings.fov).toBe(75);
    expect(settings.mouseSensitivity).toBe(1);
    expect(settings.exitFocusShortcut).toMatchObject({ code: 'KeyQ', altKey: true });
  });

  it('rejeita FOV fora dos limites', () => {
    const storage = createMemoryStorage({
      [settingsSaveSpec.key]: stored(2, { ...defaultSettings(), fov: 170 }),
    });
    expect(loadSave(storage, settingsSaveSpec).status).toBe('corrupt');
  });

  it('v1 (sem som) migra para v2 com volume padrão e mantém o resto', () => {
    const v1: Record<string, unknown> = { ...defaultSettings(), fov: 90 };
    delete v1.volume;
    const storage = createMemoryStorage({ [settingsSaveSpec.key]: stored(1, v1) });
    const loaded = loadSave(storage, settingsSaveSpec);
    expect(loaded.status).toBe('migrated');
    expect(loaded.value).toMatchObject({ fov: 90, volume: 0.5 });
  });

  it('atalho compara event.code, então Option+Q no Mac ("œ") funciona', () => {
    const shortcut = defaultSettings().exitFocusShortcut;
    const base = { altKey: true, ctrlKey: false, shiftKey: false, metaKey: false };
    expect(matchesShortcut({ ...base, code: 'KeyQ' }, shortcut)).toBe(true);
    expect(matchesShortcut({ ...base, code: 'KeyQ', ctrlKey: true }, shortcut)).toBe(false);
    expect(matchesShortcut({ ...base, code: 'KeyQ', altKey: false }, shortcut)).toBe(false);
    expect(matchesShortcut({ ...base, code: 'KeyW' }, shortcut)).toBe(false);
  });
});
