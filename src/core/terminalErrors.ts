/** Explicação em português dos erros do terminal, a partir de content/errors/terminal.json. */
import type { ErrorExplanations } from '@core/content/schemas';
import type { TerminalError } from '@sim/terminal';
import { interpolate } from './validators/types';

const GLOB_CHARS = /[*?[]/;

/** Linhas de explicação (pode ser vazia se não houver texto para o código). */
export function explainTerminalError(
  error: TerminalError,
  explanations: ErrorExplanations,
): string[] {
  const params: Record<string, string | undefined> = {
    ...error.params,
    command: error.params.command ?? error.command,
  };
  const text = (key: string) => {
    const template = explanations[key];
    return template === undefined ? null : interpolate(template, params);
  };
  const lines: (string | null)[] = [];

  if (error.code === 'command_not_found' && params.windows !== undefined) {
    lines.push(text('_hint.windows'));
  } else if (error.code === 'not_found' && GLOB_CHARS.test(params.path ?? '')) {
    lines.push(text('_hint.globNoMatch'));
  } else {
    const byReason = params.reason === undefined ? null : text(`${error.code}.${params.reason}`);
    const byCommand = error.command === undefined ? null : text(`${error.code}.${error.command}`);
    lines.push(byReason ?? byCommand ?? text(error.code));
    if (params.caseMatch !== undefined) lines.push(text('_hint.caseMatch'));
    if (params.suggestion !== undefined) lines.push(text('_hint.suggestion'));
  }
  return lines.filter((l): l is string => l !== null);
}
