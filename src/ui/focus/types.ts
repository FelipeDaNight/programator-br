import type { GameContent } from '@core/content/validateContent';

/** O que toda tela do modo focado recebe. */
export interface FocusViewProps {
  content: GameContent;
  /** Chamado aberto, ou null para o modo livre. */
  missionId: string | null;
  /**
   * A tela está à vista? As telas já abertas continuam montadas (escondidas)
   * para guardar o que o jogador fez enquanto o jogo estiver aberto.
   */
  active: boolean;
  /** Sai do modo focado (mesmo efeito do atalho). */
  onExit: () => void;
  /** Texto do atalho de saída, ex.: "Alt+Q". */
  exitShortcut: string;
}
