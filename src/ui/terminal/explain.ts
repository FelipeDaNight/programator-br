import type { GameContent } from '@core/content/validateContent';
import { explainTerminalError } from '@core/terminalErrors';
import type { TerminalError } from '@sim/terminal';

/** Função de explicação dos erros do terminal, com os textos de /content/errors. */
export const terminalExplainer =
  (content: GameContent) =>
  (error: TerminalError): readonly string[] =>
    explainTerminalError(error, content.errorExplanations);
