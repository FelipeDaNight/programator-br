/**
 * Máquina de estados do modo de jogo.
 *
 * Etapa 6: `paused` ⇄ `exploring`, guiada pelo pointer lock do navegador.
 * Etapa 7 acrescenta `entering_focus` → `focused` → `exiting_focus`, em que
 * perder o pointer lock é esperado e NÃO deve pausar o jogo.
 */

export type GameMode = { kind: 'paused' } | { kind: 'exploring' };

export type GameEvent =
  /** O navegador concedeu o pointer lock. */
  | { type: 'POINTER_LOCKED' }
  /** O navegador soltou o pointer lock (ESC, troca de aba, alt+tab...). */
  | { type: 'POINTER_UNLOCKED' };

export const initialGameMode: GameMode = { kind: 'paused' };

export function transition(mode: GameMode, event: GameEvent): GameMode {
  switch (event.type) {
    case 'POINTER_LOCKED':
      return mode.kind === 'paused' ? { kind: 'exploring' } : mode;
    case 'POINTER_UNLOCKED':
      return mode.kind === 'exploring' ? { kind: 'paused' } : mode;
  }
}

/** O jogador pode andar, olhar e interagir neste modo? */
export const acceptsWorldInput = (mode: GameMode): boolean => mode.kind === 'exploring';
