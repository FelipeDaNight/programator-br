import { createStore, useStore } from 'zustand';

/**
 * Manual do Técnico: aberto ou fechado, e em qual página.
 * Abre pelo botão da barra das telas focadas ou pelo "Ver no manual" de um
 * aviso de erro. Vive só enquanto o jogo estiver aberto.
 */
export interface ManualState {
  isOpen: boolean;
  /** Página aberta (null = índice). */
  conceptId: string | null;
  /** Abre no índice ou direto na página de um conceito. */
  show: (conceptId?: string | null) => void;
  /** Abre e fecha pelo botão da barra (abre no índice). */
  toggle: () => void;
  close: () => void;
}

export function createManualStore() {
  return createStore<ManualState>()((set, get) => ({
    isOpen: false,
    conceptId: null,
    show: (conceptId = null) => {
      set({ isOpen: true, conceptId });
    },
    toggle: () => {
      set(get().isOpen ? { isOpen: false } : { isOpen: true, conceptId: null });
    },
    close: () => {
      set({ isOpen: false });
    },
  }));
}

export const manualStore = createManualStore();

export function useManual<T>(selector: (state: ManualState) => T): T {
  return useStore(manualStore, selector);
}
