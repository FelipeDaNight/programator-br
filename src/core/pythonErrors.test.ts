import type { PythonError } from '@sim/python';
import { describe, expect, it } from 'vitest';
import { getBundledContent } from './content/bundledContent';
import { explainPythonError, explainPythonOutcome } from './pythonErrors';

const content = getBundledContent();
if (!content.ok) throw new Error('conteúdo inválido');
const explanations = content.content.errorExplanations;

const error = (e: Partial<PythonError>): PythonError => ({
  type: 'NameError',
  message: '',
  line: 3,
  traceback: '',
  ...e,
});

describe('explicação dos erros de Python', () => {
  it('NameError com sugestão', () => {
    expect(explainPythonError(error({ name: 'nota', suggestion: 'notas' }), explanations)).toEqual([
      'O nome `nota` não existe neste ponto do código (linha 3). Confira se foi criado antes e se está escrito igual.',
      'Você quis dizer `notas`?',
    ]);
  });

  it('variação escolhe o texto específico', () => {
    const colon = error({ type: 'SyntaxError', message: "expected ':'", line: 1 });
    expect(explainPythonError(colon, explanations)[0]).toContain(
      'Faltaram os dois-pontos (:) no fim da linha 1',
    );
    const operand = error({
      type: 'TypeError',
      message: "unsupported operand type(s) for +: 'int' and 'str'",
    });
    expect(explainPythonError(operand, explanations)[0]).toContain('número com texto');
  });

  it('exceção desconhecida usa o texto genérico', () => {
    expect(explainPythonError(error({ type: 'OSError' }), explanations)).toEqual([
      'O Python parou com OSError na linha 3.',
    ]);
  });

  it('tempo esgotado', () => {
    expect(explainPythonOutcome({ kind: 'timeout', seconds: 3 }, explanations)).toBe(
      'O código demorou mais de 3 segundos e foi interrompido. Será um laço que nunca termina?',
    );
  });
});
