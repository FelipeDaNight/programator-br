import type { Station } from './content/schemas';

/**
 * Máquina de estados do modo de jogo.
 *
 * ```
 * paused ⇄ exploring
 * exploring → entering_focus → focused → exiting_focus → exploring (ou paused)
 * ```
 *
 * Nos estados de foco o pointer lock é solto de propósito: perdê-lo NÃO pausa
 * o jogo. Ao terminar a volta da câmera, o jogo segue explorando se o mouse
 * já foi capturado de novo; se não, cai na pausa ("Clique para jogar").
 */

/** O que está em foco: qual objeto, de qual estação, e com qual chamado. */
export interface Focus {
  /** Id do objeto interativo (a câmera usa para achar a âncora). */
  targetId: string;
  station: Station;
  /** Chamado aberto, ou null para o modo livre da estação. */
  missionId: string | null;
}

export type GameMode =
  | { kind: 'paused' }
  | { kind: 'exploring' }
  | { kind: 'entering_focus'; focus: Focus }
  | { kind: 'focused'; focus: Focus }
  | { kind: 'exiting_focus'; focus: Focus };

export type GameEvent =
  /** O navegador concedeu o pointer lock. */
  | { type: 'POINTER_LOCKED' }
  /** O navegador soltou o pointer lock (ESC, troca de aba, alt+tab...). */
  | { type: 'POINTER_UNLOCKED' }
  /** O jogador usou (E) um objeto de uma estação. */
  | { type: 'FOCUS'; focus: Focus }
  /** Botão "Sair" ou atalho (Alt+Q). */
  | { type: 'EXIT_FOCUS' }
  /** A câmera terminou de se mover. `pointerLocked`: o mouse já está capturado? */
  | { type: 'CAMERA_ARRIVED'; pointerLocked: boolean };

export const initialGameMode: GameMode = { kind: 'paused' };

export function transition(mode: GameMode, event: GameEvent): GameMode {
  switch (event.type) {
    case 'POINTER_LOCKED':
      return mode.kind === 'paused' ? { kind: 'exploring' } : mode;
    case 'POINTER_UNLOCKED':
      return mode.kind === 'exploring' ? { kind: 'paused' } : mode;
    case 'FOCUS':
      return mode.kind === 'exploring' ? { kind: 'entering_focus', focus: event.focus } : mode;
    case 'EXIT_FOCUS':
      return mode.kind === 'entering_focus' || mode.kind === 'focused'
        ? { kind: 'exiting_focus', focus: mode.focus }
        : mode;
    case 'CAMERA_ARRIVED':
      if (mode.kind === 'entering_focus') return { kind: 'focused', focus: mode.focus };
      if (mode.kind === 'exiting_focus') {
        return event.pointerLocked ? { kind: 'exploring' } : { kind: 'paused' };
      }
      return mode;
  }
}

/** O jogador pode andar, olhar e interagir neste modo? */
export const acceptsWorldInput = (mode: GameMode): boolean => mode.kind === 'exploring';

/** A câmera está (indo, parada ou voltando) num objeto, e não nos olhos do jogador? */
export const isFocusMode = (
  mode: GameMode,
): mode is Extract<GameMode, { kind: 'entering_focus' | 'focused' | 'exiting_focus' }> =>
  mode.kind === 'entering_focus' || mode.kind === 'focused' || mode.kind === 'exiting_focus';
