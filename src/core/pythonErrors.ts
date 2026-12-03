/** Explicação em português dos erros de Python, a partir de content/errors/python.json. */
import type { ErrorExplanations } from '@core/content/schemas';
import { pythonErrorVariant, type PythonError, type PythonOutcome } from '@sim/python';
import { interpolate } from './validators/types';

/** Chaves obrigatórias em content/errors além de uma por exceção conhecida. */
export const PYTHON_EXTRA_KEYS = [
  '_python.generic',
  '_python.timeout',
  '_python.crash',
  '_hint.pythonSuggestion',
] as const;

export function explainPythonError(error: PythonError, explanations: ErrorExplanations): string[] {
  const params = {
    type: error.type,
    message: error.message,
    line: error.line ?? '?',
    name: error.name,
    suggestion: error.suggestion,
  };
  const text = (key: string) => {
    const template = explanations[key];
    return template === undefined ? null : interpolate(template, params);
  };
  const variant = pythonErrorVariant(error);
  const main =
    (variant === null ? null : text(`${error.type}.${variant}`)) ??
    text(error.type) ??
    text('_python.generic');
  const lines = [main];
  if (error.suggestion !== undefined) lines.push(text('_hint.pythonSuggestion'));
  return lines.filter((l): l is string => l !== null);
}

/** Explicação quando o problema não é do código do jogador (tempo, Python fora do ar). */
export function explainPythonOutcome(
  outcome: Exclude<PythonOutcome, { kind: 'done' }>,
  explanations: ErrorExplanations,
): string {
  const key = outcome.kind === 'timeout' ? '_python.timeout' : '_python.crash';
  const params = outcome.kind === 'timeout' ? { seconds: outcome.seconds } : {};
  return interpolate(explanations[key] ?? key, params);
}
