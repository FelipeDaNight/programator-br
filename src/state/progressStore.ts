import type { GameContent } from '@core/content/validateContent';
import {
  completeMission,
  emptyProgress,
  type CompletionResult,
  type Progress,
  type XpReward,
} from '@core/progression';
import type { Rank } from '@core/content/schemas';
import {
  getBrowserStorage,
  loadSave,
  writeSave,
  type KeyValueStorage,
  type LoadStatus,
} from '@core/save';
import { progressSaveSpec } from '@core/saveSpecs';
import { createStore, useStore } from 'zustand';

export interface LastCompletion {
  missionId: string;
  reward: XpReward;
  promotedTo: Rank | null;
}

export interface ProgressState {
  progress: Progress;
  /** Como o save foi carregado (útil para avisar o jogador de save corrompido). */
  loadStatus: LoadStatus;
  lastCompletion: LastCompletion | null;
  completeMission: (content: GameContent, missionId: string, hintsUsed: number) => CompletionResult;
  dismissLastCompletion: () => void;
  reset: () => void;
}

/** Store fino: as regras ficam em @core/progression; aqui só estado + persistência. */
export function createProgressStore(storage: KeyValueStorage | null, now = () => new Date()) {
  const loaded = loadSave(storage, progressSaveSpec);

  const store = createStore<ProgressState>()((set, get) => ({
    progress: loaded.value,
    loadStatus: loaded.status,
    lastCompletion: null,
    completeMission: (content, missionId, hintsUsed) => {
      const result = completeMission(content, get().progress, missionId, hintsUsed, now());
      if (result.ok) {
        set({
          progress: result.progress,
          lastCompletion: { missionId, reward: result.reward, promotedTo: result.promotedTo },
        });
      }
      return result;
    },
    dismissLastCompletion: () => {
      set({ lastCompletion: null });
    },
    reset: () => {
      set({ progress: emptyProgress(), lastCompletion: null });
    },
  }));

  store.subscribe((state, previous) => {
    if (state.progress !== previous.progress) writeSave(storage, progressSaveSpec, state.progress);
  });

  return store;
}

export const progressStore = createProgressStore(getBrowserStorage());

export function useProgress<T>(selector: (state: ProgressState) => T): T {
  return useStore(progressStore, selector);
}
