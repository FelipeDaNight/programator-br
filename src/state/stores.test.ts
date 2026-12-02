import { getBundledContent } from '@core/content/bundledContent';
import type { GameContent } from '@core/content/validateContent';
import { createMemoryStorage } from '@core/save';
import { progressSaveSpec, settingsSaveSpec } from '@core/saveSpecs';
import { describe, expect, it } from 'vitest';
import { createProgressStore } from './progressStore';
import { createSettingsStore } from './settingsStore';

function content(): GameContent {
  const result = getBundledContent();
  if (!result.ok) throw new Error('conteúdo inválido');
  return result.content;
}

const fixedNow = () => new Date('2026-12-02T12:00:00Z');

describe('progressStore', () => {
  it('salva ao concluir e recarrega numa sessão nova', () => {
    const storage = createMemoryStorage();
    const store = createProgressStore(storage, fixedNow);
    expect(store.getState().loadStatus).toBe('empty');

    const result = store.getState().completeMission(content(), 'term-01-demo', 0);
    expect(result.ok).toBe(true);
    expect(store.getState().lastCompletion?.missionId).toBe('term-01-demo');
    expect(storage.getItem(progressSaveSpec.key)).toContain('term-01-demo');

    const reloaded = createProgressStore(storage, fixedNow);
    expect(reloaded.getState().loadStatus).toBe('loaded');
    expect(Object.keys(reloaded.getState().progress.completed)).toEqual(['term-01-demo']);
  });

  it('não altera nada (nem grava) quando a missão está bloqueada', () => {
    const storage = createMemoryStorage();
    const store = createProgressStore(storage, fixedNow);
    const result = store.getState().completeMission(content(), 'net-03-challenge', 0);
    expect(result).toEqual({ ok: false, reason: 'locked' });
    expect(storage.getItem(progressSaveSpec.key)).toBeNull();
  });

  it('reset zera o progresso salvo', () => {
    const storage = createMemoryStorage();
    const store = createProgressStore(storage, fixedNow);
    store.getState().completeMission(content(), 'term-01-demo', 0);
    store.getState().reset();
    expect(createProgressStore(storage).getState().progress.completed).toEqual({});
  });

  it('save corrompido não derruba o jogo', () => {
    const storage = createMemoryStorage({ [progressSaveSpec.key]: 'lixo' });
    const store = createProgressStore(storage);
    expect(store.getState().loadStatus).toBe('corrupt');
    expect(store.getState().progress.completed).toEqual({});
  });
});

describe('settingsStore', () => {
  it('limita FOV e sensibilidade e persiste', () => {
    const storage = createMemoryStorage();
    const store = createSettingsStore(storage);
    store.getState().setFov(200);
    store.getState().setMouseSensitivity(0);
    expect(store.getState().settings.fov).toBe(100);
    expect(store.getState().settings.mouseSensitivity).toBe(0.1);
    expect(storage.getItem(settingsSaveSpec.key)).toContain('"fov":100');
    expect(createSettingsStore(storage).getState().settings.fov).toBe(100);
  });
});
