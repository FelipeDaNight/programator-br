import { beforeAll, describe, expect, it } from 'vitest';
import type { PythonEngine } from './engine';
import { pythonErrorVariant, type PythonQuery } from './protocol';
import { loadTestEngine } from './testEngine';

let engine: PythonEngine;
beforeAll(async () => {
  engine = await loadTestEngine();
}, 60_000);

const run = (code: string) => engine.handle({ type: 'run', code });
const inspect = (code: string, ...queries: PythonQuery[]) =>
  engine.handle({ type: 'inspect', code, queries });

const MEDIA = `def calcular_media(notas):
    total = 0
    for nota in notas:
        total = total + nota
    return total / len(notas)
`;

describe('executar', () => {
  it('captura o print', () => {
    expect(run('print("olá")\nprint(1 + 2)')).toEqual({
      stdout: 'olá\n3\n',
      error: null,
      results: [],
    });
  });

  it('cada execução começa do zero', () => {
    run('x = 10');
    expect(run('print(x)').error?.type).toBe('NameError');
  });

  it('erro de sintaxe com linha e variação', () => {
    const { error } = run('def f()\n    return 1');
    expect(error).toMatchObject({ type: 'SyntaxError', line: 1 });
    expect(error && pythonErrorVariant(error)).toBe('colon');
  });

  it('indentação', () => {
    const { error } = run('def f():\nreturn 1');
    expect(error?.type).toBe('IndentationError');
    expect(error && pythonErrorVariant(error)).toBe('expected');
  });

  it('NameError sugere o nome parecido e o traceback mostra só o código do jogador', () => {
    const code = 'def calcular(notas):\n    return len(nota)\n\ncalcular([1])';
    const { error } = run(code);
    expect(error).toMatchObject({ type: 'NameError', name: 'nota', suggestion: 'notas', line: 2 });
    expect(error?.traceback).toContain('File "<seu código>", line 2, in calcular');
    expect(error?.traceback).not.toContain('harness');
    expect(error?.traceback).not.toContain('_executar');
  });

  it('input() não é usado nas missões', () => {
    expect(run('nome = input()').error?.type).toBe('EntradaNaoSuportada');
  });

  it('o que foi impresso antes do erro aparece', () => {
    expect(run('print("antes")\n1 / 0')).toMatchObject({
      stdout: 'antes\n',
      error: { type: 'ZeroDivisionError', line: 2 },
    });
  });
});

describe('consultas', () => {
  it('função: existe, é chamável, quantos parâmetros', () => {
    const { results } = inspect(
      MEDIA + 'valor = 3',
      { kind: 'function', name: 'calcular_media' },
      { kind: 'function', name: 'outra' },
      { kind: 'function', name: 'valor' },
    );
    expect(results).toEqual([
      { kind: 'function', exists: true, callable: true, params: 1, similar: null },
      { kind: 'function', exists: false, callable: false, params: null, similar: null },
      { kind: 'function', exists: true, callable: false, params: null, similar: null },
    ]);
  });

  it('função com nome parecido (quase acertou)', () => {
    const { results } = inspect(MEDIA, { kind: 'function', name: 'calcula_media' });
    expect(results[0]).toMatchObject({ exists: false, similar: 'calcular_media' });
  });

  it('chamada: valor em JSON, erros e função ausente', () => {
    const { results } = inspect(
      MEDIA,
      { kind: 'call', name: 'calcular_media', args: [[7, 8, 9]] },
      { kind: 'call', name: 'calcular_media', args: [[]] },
      { kind: 'call', name: 'nao_existe', args: [] },
    );
    expect(results[0]).toMatchObject({ ok: true, value: { json: 8, repr: '8.0', jsonable: true } });
    expect(results[1]).toMatchObject({ ok: false, error: { type: 'ZeroDivisionError', line: 5 } });
    expect(results[2]).toMatchObject({ ok: false, missing: true });
  });

  it('cada chamada recebe uma cópia nova dos argumentos', () => {
    const code = 'def f(lista):\n    lista.append(1)\n    return len(lista)';
    const call = { kind: 'call', name: 'f', args: [[]] } as const;
    const { results } = inspect(code, call, call);
    expect(results.map((r) => (r.kind === 'call' ? r.value?.json : null))).toEqual([1, 1]);
  });

  it('valores sem JSON viram repr', () => {
    const { results } = inspect('def f():\n    return {1, 2}', {
      kind: 'call',
      name: 'f',
      args: [],
    });
    expect(results[0]).toMatchObject({ value: { jsonable: false, repr: '{1, 2}' } });
  });

  it('estrutura do código (ast), dentro de uma função', () => {
    const { results } = inspect(
      MEDIA + '\nprint(sum([1]))',
      { kind: 'ast', function: 'calcular_media', nodes: ['For', 'While'], calls: ['len', 'sum'] },
      { kind: 'ast', nodes: [], calls: ['sum'] },
      { kind: 'ast', function: 'outra', nodes: [], calls: [] },
    );
    expect(results).toEqual([
      {
        kind: 'ast',
        functionFound: true,
        nodes: { For: true, While: false },
        calls: { len: true, sum: false },
      },
      { kind: 'ast', functionFound: true, nodes: {}, calls: { sum: true } },
      { kind: 'ast', functionFound: false, nodes: {}, calls: {} },
    ]);
  });

  it('se o arquivo tem erro, as consultas não rodam', () => {
    const response = inspect('def f(:\n', { kind: 'function', name: 'f' });
    expect(response.error?.type).toBe('SyntaxError');
    expect(response.results).toEqual([]);
  });
});
