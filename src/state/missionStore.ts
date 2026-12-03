import type { Station } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { missionStatus } from '@core/progression';
import { createStore, useStore } from 'zustand';
import { progressStore } from './progressStore';

/**
 * Chamado aberto em cada estação (no máximo um por estação).
 * O andamento (terminal, código, passos) vive na tela da missão, que fica
 * montada enquanto o jogo estiver aberto; aqui só fica qual missão está aberta.
 */
export interface MissionState {
  open: Readonly<Record<Station, string | null>>;
  /** Sobe a cada "Recomeçar": a tela recria a missão do zero. */
  attempts: Readonly<Record<string, number>>;
  /**
   * Abre um chamado na estação dele. Recusa se estiver bloqueado ou se já
   * houver outro aberto lá. Concluídos podem ser refeitos (sem XP novo).
   */
  openMission: (content: GameContent, missionId: string) => OpenResult;
  closeMission: (station: Station) => void;
  restartMission: (missionId: string) => void;
}

export type OpenResult =
  | { ok: true; station: Station }
  | { ok: false; reason: 'unknown' | 'locked' | 'busy'; busyWith?: string };

export function createMissionStore(getProgress = () => progressStore.getState().progress) {
  return createStore<MissionState>()((set, get) => ({
    open: { workstation: null, rack: null },
    attempts: {},
    openMission: (content, missionId) => {
      const mission = content.missionsById.get(missionId);
      if (!mission) return { ok: false, reason: 'unknown' };
      if (missionStatus(content, getProgress(), mission).kind === 'locked') {
        return { ok: false, reason: 'locked' };
      }
      const current = get().open[mission.station];
      if (current === missionId) return { ok: true, station: mission.station };
      if (current) return { ok: false, reason: 'busy', busyWith: current };
      set((s) => ({ open: { ...s.open, [mission.station]: missionId } }));
      return { ok: true, station: mission.station };
    },
    closeMission: (station) => {
      set((s) => ({ open: { ...s.open, [station]: null } }));
    },
    restartMission: (missionId) => {
      set((s) => ({ attempts: { ...s.attempts, [missionId]: (s.attempts[missionId] ?? 0) + 1 } }));
    },
  }));
}

export const missionStore = createMissionStore();

export function useMissions<T>(selector: (state: MissionState) => T): T {
  return useStore(missionStore, selector);
}
