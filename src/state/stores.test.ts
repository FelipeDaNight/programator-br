import { getBundledContent } from '@core/content/bundledContent';
import type { GameContent } from '@core/content/validateContent';
import { createMemoryStorage } from '@core/save';
import { progressSaveSpec, settingsSaveSpec } from '@core/saveSpecs';
import { describe, expect, it, vi } from 'vitest';
import { createGameStore } from './gameStore';
import { createManualStore } from './manualStore';
import { createMissionStore } from './missionStore';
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
    store.getState().setVolume(1.5);
    expect(store.getState().settings.volume).toBe(1);
    expect(store.getState().settings.fov).toBe(100);
    expect(store.getState().settings.mouseSensitivity).toBe(0.1);
    expect(storage.getItem(settingsSaveSpec.key)).toContain('"fov":100');
    expect(createSettingsStore(storage).getState().settings.fov).toBe(100);
  });
});

describe('gameStore: modo focado', () => {
  const focus = { targetId: 'workstation-main', station: 'workstation' } as const;

  it('sair pede o pointer lock na hora (o clique/tecla é o gesto) e começa a volta da câmera', () => {
    const store = createGameStore();
    const request = vi.fn();
    store.getState().setPointerLockRequester(request);
    store.getState().dispatch({ type: 'POINTER_LOCKED' });
    store.getState().setTarget({ id: 'workstation-main', label: 'Usar', station: 'workstation' });
    store.getState().dispatch({ type: 'FOCUS', focus });
    expect(store.getState().target).toBeNull();
    store.getState().dispatch({ type: 'CAMERA_ARRIVED', pointerLocked: false });
    expect(store.getState().mode.kind).toBe('focused');

    store.getState().exitFocus();
    expect(request).toHaveBeenCalledOnce();
    expect(store.getState().mode).toEqual({ kind: 'exiting_focus', focus });
  });

  it('fora do foco, sair não faz nada', () => {
    const store = createGameStore();
    const request = vi.fn();
    store.getState().setPointerLockRequester(request);
    store.getState().exitFocus();
    expect(request).not.toHaveBeenCalled();
    expect(store.getState().mode.kind).toBe('paused');
  });
});

describe('missionStore', () => {
  it('abre o chamado na estação dele, um por vez; bloqueado não abre', () => {
    let progress = createProgressStore(createMemoryStorage(), fixedNow);
    const store = createMissionStore(() => progress.getState().progress);
    const c = content();

    expect(store.getState().openMission(c, 'term-02-guided')).toEqual({
      ok: false,
      reason: 'locked',
    });
    expect(store.getState().openMission(c, 'term-01-demo')).toEqual({
      ok: true,
      station: 'workstation',
    });
    expect(store.getState().openMission(c, 'py-01-demo')).toEqual({
      ok: false,
      reason: 'busy',
      busyWith: 'term-01-demo',
    });
    expect(store.getState().openMission(c, 'term-01-demo').ok).toBe(true);

    store.getState().closeMission('workstation');
    progress = createProgressStore(createMemoryStorage(), fixedNow);
    progress.getState().completeMission(c, 'term-01-demo', 0);
    expect(store.getState().openMission(c, 'term-02-guided').ok).toBe(true);
    expect(store.getState().open).toEqual({ workstation: 'term-02-guided', rack: null });
  });

  it('recomeçar sobe a tentativa da missão', () => {
    const store = createMissionStore(() => ({ completed: {} }));
    store.getState().restartMission('term-01-demo');
    store.getState().restartMission('term-01-demo');
    expect(store.getState().attempts['term-01-demo']).toBe(2);
  });
});

describe('manualStore', () => {
  it('abre no índice ou numa página; o botão alterna e reabre no índice', () => {
    const store = createManualStore();
    store.getState().show('sh.mv');
    expect(store.getState()).toMatchObject({ isOpen: true, conceptId: 'sh.mv' });
    store.getState().toggle();
    expect(store.getState().isOpen).toBe(false);
    store.getState().toggle();
    expect(store.getState()).toMatchObject({ isOpen: true, conceptId: null });
    store.getState().close();
    expect(store.getState().isOpen).toBe(false);
  });
});
