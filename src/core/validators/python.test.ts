import type { GuidedStep } from '@core/content/schemas';
import type { PythonEngine } from '@sim/python/engine';
import { loadTestEngine } from '@sim/python/testEngine';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  planPythonCheck,
  planPythonStep,
  pythonLiteral,
  sameValue,
  type PythonValidator,
} from './python';

let engine: PythonEngine;
beforeAll(async () => {
  engine = await loadTestEngine();
}, 60_000);

function check(code: string, ...validators: PythonValidator[]) {
  const plan = planPythonCheck(validators);
  return plan.interpret(engine.handle({ type: 'inspect', code, queries: plan.queries }));
}

const defined: PythonValidator = { type: 'python_function_defined', function: 'media', params: 1 };
const tests: PythonValidator = {
  type: 'python_tests',
  function: 'media',
  cases: [{ args: [[7, 8, 9]], expected: 8, tolerance: 0.001 }],
};
const usesLen: PythonValidator = {
  type: 'python_ast',
  function: 'media',
  must: [{ call: 'len' }, { node: 'Return' }],
};

const MEDIA = 'def media(notas):\n    return sum(notas) / len(notas)\n';

describe('ajudantes', () => {
  it('literal do Python e comparação com tolerância', () => {
    expect(pythonLiteral([7, 'a', true, null, { x: 1.5 }])).toBe(
      "[7, 'a', True, None, {'x': 1.5}]",
    );
    expect(sameValue(8.0004, 8, 0.001)).toBe(true);
    expect(sameValue(8.1, 8, 0.001)).toBe(false);
    expect(sameValue([1, [2]], [1, [2]])).toBe(true);
    expect(sameValue(true, 1)).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});

describe('python_function_defined', () => {
  it('passa; nome parecido; parâmetros errados; ausente', () => {
    expect(check(MEDIA, defined)[0]?.passed).toBe(true);
    expect(check(MEDIA.replace('media', 'medias'), defined)[0]?.message).toBe(
      'Encontrei a função `medias`, mas o nome pedido é `media`.',
    );
    expect(check('def media(a, b):\n    return 0', defined)[0]?.message).toBe(
      'A função `media` recebe 2 parâmetro(s); o pedido é 1.',
    );
    expect(check('x = 1', defined)[0]?.message).toBe('Não encontrei a função `media`.');
  });
});

describe('python_tests', () => {
  it('passa com o valor certo (8.0 == 8)', () => {
    expect(check(MEDIA, tests)[0]?.passed).toBe(true);
  });

  it('valor errado: mostra argumentos, obtido e esperado como Python', () => {
    expect(check('def media(notas):\n    return sum(notas)', tests)[0]?.message).toBe(
      'Com [7, 8, 9], `media` retornou 24; o esperado era 8.',
    );
    const custom = { ...tests, message: 'Notas {args}: deu {got}, era {expected}.' };
    expect(check('def media(notas):\n    return 1', custom)[0]?.message).toBe(
      'Notas [7, 8, 9]: deu 1, era 8.',
    );
  });

  it('esqueceu o return', () => {
    expect(check('def media(notas):\n    x = sum(notas) / len(notas)', tests)[0]?.message).toBe(
      '`media([7, 8, 9])` não devolveu nada (None). Faltou o `return`?',
    );
  });

  it('erro durante a chamada', () => {
    expect(check('def media(notas):\n    return notas[10]', tests)[0]?.message).toBe(
      'Ao chamar `media([7, 8, 9])`, o Python parou com IndexError na linha 2: list index out of range',
    );
  });

  it('erro no arquivo reprova todos, com a linha', () => {
    expect(check('def media(notas)\n    return 1', defined, tests).map((r) => r.message)).toEqual([
      'O código parou com SyntaxError na linha 1 antes de eu conseguir testar. Corrija o erro e execute de novo.',
      'O código parou com SyntaxError na linha 1 antes de eu conseguir testar. Corrija o erro e execute de novo.',
    ]);
  });
});

describe('python_ast', () => {
  it('chamada e nó exigidos', () => {
    expect(check(MEDIA, usesLen)[0]?.passed).toBe(true);
    expect(check('def media(notas):\n    return sum(notas) / 3', usesLen)[0]?.message).toBe(
      'Use `len(...)` dentro de `media`.',
    );
    expect(check('def media(notas):\n    print(len(notas))', usesLen)[0]?.message).toBe(
      'Falta um `return` dentro de `media`.',
    );
  });
});

describe('passo guiado', () => {
  const step: GuidedStep = {
    id: 'dividir',
    instruction: '',
    hint: '',
    validator: tests,
    commonMistakes: [
      {
        detector: { ...tests, cases: [{ args: [[7, 8, 9]], expected: 24 }] },
        message: 'Devolveu a soma.',
      },
    ],
  };
  const stepCheck = (code: string) => {
    const plan = planPythonStep(step);
    return plan.interpret(engine.handle({ type: 'inspect', code, queries: plan.queries }));
  };

  it('erro comum tem feedback próprio', () => {
    expect(stepCheck('def media(notas):\n    return sum(notas)').message).toBe('Devolveu a soma.');
    expect(stepCheck(MEDIA).passed).toBe(true);
  });
});

describe('mensagem do conteúdo', () => {
  it('a de python_tests não é usada quando a função nem existe', () => {
    const custom = { ...tests, message: 'Deu {got}, era {expected}.' };
    expect(check('x = 1', custom)[0]?.message).toBe('Não encontrei a função `media`.');
  });
});
