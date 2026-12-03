import type { Station } from '@core/content/schemas';
import { initialGameMode, transition, type GameEvent, type GameMode } from '@core/gameMachine';
import { createStore, useStore } from 'zustand';

/** Objeto do cenário sob a mira. */
export interface InteractTarget {
  id: string;
  /** Texto do prompt: "[E] {label}". */
  label: string;
  /** Estação de trabalho ligada a missões, ou null para objetos decorativos. */
  station: Station | null;
  /** Mensagem mostrada ao usar objetos decorativos. */
  message?: string;
}

export interface Notice {
  id: number;
  text: string;
}

export interface GameState {
  mode: GameMode;
  /** Objeto na mira (até ~2 m), ou null. */
  target: InteractTarget | null;
  /** Mensagem temporária no centro da tela. */
  notice: Notice | null;
  /** Erro ao pedir o pointer lock (ex.: o Chrome recusa por ~1 s depois do ESC). */
  pointerLockError: string | null;
  /** Registrada pela cena 3D; a UI chama ao clicar em "Jogar". */
  requestPointerLock: (() => void) | null;
  /** Medidor de FPS (F3). */
  showFps: boolean;

  dispatch: (event: GameEvent) => void;
  /**
   * Sai do modo focado ("Sair" ou Alt+Q). Pede o pointer lock na hora: o clique
   * ou a tecla é o gesto que o navegador exige, e o jogador volta a andar sem
   * clicar de novo.
   */
  exitFocus: () => void;
  setTarget: (target: InteractTarget | null) => void;
  showNotice: (text: string) => void;
  clearNotice: (id: number) => void;
  setPointerLockError: (message: string | null) => void;
  setPointerLockRequester: (request: (() => void) | null) => void;
  toggleFps: () => void;
}

let noticeSeq = 0;

export function createGameStore() {
  return createStore<GameState>()((set, get) => ({
    mode: initialGameMode,
    target: null,
    notice: null,
    pointerLockError: null,
    requestPointerLock: null,
    showFps: false,

    dispatch: (event) => {
      const next = transition(get().mode, event);
      if (next !== get().mode) {
        set({
          mode: next,
          // Fora da exploração nada fica na mira.
          ...(next.kind !== 'exploring' && { target: null }),
          ...(event.type === 'POINTER_LOCKED' && { pointerLockError: null }),
        });
      }
    },
    exitFocus: () => {
      const { mode, requestPointerLock, dispatch } = get();
      if (mode.kind !== 'entering_focus' && mode.kind !== 'focused') return;
      requestPointerLock?.();
      dispatch({ type: 'EXIT_FOCUS' });
    },
    setTarget: (target) => {
      const current = get().target;
      if (current?.id !== target?.id) set({ target });
    },
    showNotice: (text) => {
      noticeSeq += 1;
      set({ notice: { id: noticeSeq, text } });
    },
    clearNotice: (id) => {
      if (get().notice?.id === id) set({ notice: null });
    },
    setPointerLockError: (message) => {
      set({ pointerLockError: message });
    },
    setPointerLockRequester: (request) => {
      set({ requestPointerLock: request });
    },
    toggleFps: () => {
      set((s) => ({ showFps: !s.showFps }));
    },
  }));
}

export const gameStore = createGameStore();

export function useGame<T>(selector: (state: GameState) => T): T {
  return useStore(gameStore, selector);
}
