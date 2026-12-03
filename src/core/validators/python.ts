/**
 * Validadores de Python. O Python (worker) devolve fatos: a função existe?
 * o que retornou? usa `len`? Aqui esses fatos viram aprovado/reprovado com
 * feedback em português. Nunca se compara a saída como texto.
 */
import type { GuidedStep, JsonValue, Validator } from '@core/content/schemas';
import type { PythonError, PythonQuery, PythonResponse, QueryResult } from '@sim/python';
import { fail, interpolate, mistake as mistakeResult, pass, type ValidatorResult } from './types';

export const PYTHON_VALIDATOR_TYPES = [
  'python_function_defined',
  'python_tests',
  'python_ast',
] as const;

export type PythonValidator = Extract<Validator, { type: (typeof PYTHON_VALIDATOR_TYPES)[number] }>;

export function isPythonValidator(validator: Validator): validator is PythonValidator {
  return (PYTHON_VALIDATOR_TYPES as readonly string[]).includes(validator.type);
}

/** Valor JSON escrito como literal do Python: [7, 8, 9], 'texto', True, None. */
export function pythonLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (Array.isArray(value)) return `[${value.map(pythonLiteral).join(', ')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value).map(
      ([k, v]) => `${pythonLiteral(k)}: ${pythonLiteral(v)}`,
    );
    return `{${entries.join(', ')}}`;
  }
  return typeof value === 'bigint' ? value.toString() : '?';
}

/** Igualdade de valores JSON; números com tolerância absoluta. */
export function sameValue(got: unknown, expected: JsonValue, tolerance = 0): boolean {
  if (typeof expected === 'number') {
    return typeof got === 'number' && Math.abs(got - expected) <= tolerance;
  }
  if (Array.isArray(expected)) {
    return (
      Array.isArray(got) &&
      got.length === expected.length &&
      expected.every((e, i) => sameValue(got[i], e, tolerance))
    );
  }
  if (expected !== null && typeof expected === 'object') {
    if (got === null || typeof got !== 'object' || Array.isArray(got)) return false;
    const gotRecord = got as Record<string, unknown>;
    const keys = Object.keys(expected);
    return (
      keys.length === Object.keys(gotRecord).length &&
      keys.every((k) => k in gotRecord && sameValue(gotRecord[k], expected[k] ?? null, tolerance))
    );
  }
  return got === expected;
}

const describeError = (e: PythonError) =>
  `${e.type}${e.line === null ? '' : ` na linha ${String(e.line)}`}`;

const NODE_LABEL: Record<string, string> = {
  Return: 'um `return`',
  For: 'um laço `for`',
  While: 'um laço `while`',
  If: 'um `if`',
  Assign: 'uma atribuição (`=`)',
  AugAssign: 'uma atribuição como `+=`',
};

function missingFunction(
  v: PythonValidator,
  name: string,
  info: QueryResult | undefined,
): ValidatorResult {
  if (info?.kind === 'function' && info.similar) {
    return fail(
      `Encontrei a função \`${info.similar}\`, mas o nome pedido é \`${name}\`.`,
      v.concept,
    );
  }
  if (info?.kind === 'function' && info.exists) {
    return fail(`\`${name}\` existe, mas não é uma função.`, v.concept);
  }
  // A mensagem do conteúdo só fala de função ausente no python_function_defined;
  // a de python_tests fala de valores ({got}, {expected}).
  const custom = v.type === 'python_function_defined' ? v.message : undefined;
  return fail(custom ?? `Não encontrei a função \`${name}\`.`, v.concept);
}

interface Plan {
  queries: PythonQuery[];
  interpret: (results: readonly QueryResult[]) => ValidatorResult;
}

function planOne(v: PythonValidator): Plan {
  switch (v.type) {
    case 'python_function_defined':
      return {
        queries: [{ kind: 'function', name: v.function }],
        interpret: ([info]) => {
          if (info?.kind !== 'function' || !info.callable) {
            return missingFunction(v, v.function, info);
          }
          if (v.params !== undefined && info.params !== v.params) {
            return fail(
              v.message ??
                `A função \`${v.function}\` recebe ${String(info.params ?? 0)} parâmetro(s); o pedido é ${String(v.params)}.`,
              v.concept,
            );
          }
          return pass(v.concept);
        },
      };

    case 'python_tests':
      return {
        queries: [
          { kind: 'function', name: v.function },
          ...v.cases.map((c): PythonQuery => ({ kind: 'call', name: v.function, args: c.args })),
        ],
        interpret: ([info, ...calls]) => {
          if (info?.kind !== 'function' || !info.callable) {
            return missingFunction(v, v.function, info);
          }
          for (const [i, testCase] of v.cases.entries()) {
            const call = calls[i];
            if (call?.kind !== 'call') return fail('Resposta inesperada do Python.', v.concept);
            const args = testCase.args.map(pythonLiteral).join(', ');
            const callText = `${v.function}(${args})`;
            if (!call.ok) {
              return fail(
                call.error
                  ? `Ao chamar \`${callText}\`, o Python parou com ${describeError(call.error)}: ${call.error.message}`
                  : `Não consegui chamar \`${callText}\`.`,
                v.concept,
              );
            }
            const value = call.value;
            if (value?.jsonable && sameValue(value.json, testCase.expected, testCase.tolerance)) {
              continue;
            }
            const got = value?.repr ?? 'None';
            if (got === 'None') {
              return fail(
                `\`${callText}\` não devolveu nada (None). Faltou o \`return\`?`,
                v.concept,
              );
            }
            const params = { args, got, expected: pythonLiteral(testCase.expected) };
            return fail(
              interpolate(
                v.message ??
                  'Com {args}, `' + v.function + '` retornou {got}; o esperado era {expected}.',
                params,
              ),
              v.concept,
            );
          }
          return pass(v.concept);
        },
      };

    case 'python_ast': {
      const nodes = v.must.flatMap((r) => ('node' in r ? [r.node] : []));
      const calls = v.must.flatMap((r) => ('call' in r ? [r.call] : []));
      return {
        queries: [{ kind: 'ast', ...(v.function && { function: v.function }), nodes, calls }],
        interpret: ([found]) => {
          if (found?.kind !== 'ast') return fail('Resposta inesperada do Python.', v.concept);
          if (!found.functionFound) {
            return fail(`Não encontrei a função \`${v.function ?? ''}\`.`, v.concept);
          }
          const where = v.function ? ` dentro de \`${v.function}\`` : '';
          const missingCall = calls.find((c) => !found.calls[c]);
          if (missingCall) {
            return fail(v.message ?? `Use \`${missingCall}(...)\`${where}.`, v.concept);
          }
          const missingNode = nodes.find((n) => !found.nodes[n]);
          if (missingNode) {
            return fail(
              v.message ?? `Falta ${NODE_LABEL[missingNode] ?? missingNode}${where}.`,
              v.concept,
            );
          }
          return pass(v.concept);
        },
      };
    }
  }
}

export interface PythonCheck<R> {
  queries: PythonQuery[];
  /** Converte a resposta do Python no resultado. */
  interpret: (response: PythonResponse) => R;
}

/** Consultas para avaliar vários validadores de uma vez (uma ida ao Python). */
export function planPythonCheck(
  validators: readonly PythonValidator[],
): PythonCheck<ValidatorResult[]> {
  const plans = validators.map(planOne);
  const queries = plans.flatMap((p) => p.queries);
  return {
    queries,
    interpret: (response) => {
      if (response.error) {
        const message = `O código parou com ${describeError(response.error)} antes de eu conseguir testar. Corrija o erro e execute de novo.`;
        return validators.map((v) => fail(message, v.concept));
      }
      let offset = 0;
      return plans.map((plan) => {
        const slice = response.results.slice(offset, offset + plan.queries.length);
        offset += plan.queries.length;
        return plan.interpret(slice);
      });
    },
  };
}

/**
 * Passo de uma missão guiada de Python. Um erro comum detectado reprova o
 * passo com o feedback dele (ex.: devolveu a soma em vez da média).
 */
export function planPythonStep(step: GuidedStep): PythonCheck<ValidatorResult> {
  const main = isPythonValidator(step.validator) ? step.validator : null;
  const mistakes = step.commonMistakes.filter((m) => isPythonValidator(m.detector));
  const detectors = mistakes.map((m) => m.detector).filter(isPythonValidator);
  const check = planPythonCheck(main ? [main, ...detectors] : detectors);
  return {
    queries: check.queries,
    interpret: (response) => {
      if (!main) return fail('Este passo não é de Python.');
      const [result, ...detected] = check.interpret(response);
      const mistake = mistakes.find((_m, i) => detected[i]?.passed);
      if (mistake) return mistakeResult(mistake.message, mistake.concept ?? main.concept);
      return result ?? fail('Passo inválido.');
    },
  };
}
