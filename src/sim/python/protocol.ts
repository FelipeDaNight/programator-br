/** Mensagens entre o jogo e o Python (Pyodide). Só dados: tudo vira JSON. */

export type PythonQuery =
  | { kind: 'function'; name: string }
  | { kind: 'call'; name: string; args: readonly unknown[] }
  | { kind: 'ast'; function?: string; nodes: readonly string[]; calls: readonly string[] };

export type PythonRequest =
  | { type: 'run'; code: string }
  | { type: 'inspect'; code: string; queries: readonly PythonQuery[] };

export interface PythonError {
  /** Nome da exceção: NameError, SyntaxError... */
  type: string;
  message: string;
  /** Linha no código do jogador. */
  line: number | null;
  /** Traceback como o Python mostra, só com as linhas do jogador. */
  traceback: string;
  /** NameError: o nome que não existe e um parecido, se houver. */
  name?: string;
  suggestion?: string;
}

export interface ReturnedValue {
  /** O valor em JSON (listas, números, textos...), ou null se não der. */
  json: unknown;
  repr: string;
  jsonable: boolean;
}

export type QueryResult =
  | {
      kind: 'function';
      exists: boolean;
      callable: boolean;
      params: number | null;
      /** Função do jogador com nome parecido, quando a pedida não existe. */
      similar: string | null;
    }
  | {
      kind: 'call';
      ok: boolean;
      /** A função não existe (ou não é função). */
      missing: boolean;
      value: ReturnedValue | null;
      stdout: string;
      error: PythonError | null;
    }
  | {
      kind: 'ast';
      functionFound: boolean;
      nodes: Record<string, boolean>;
      calls: Record<string, boolean>;
    };

export interface PythonResponse {
  stdout: string;
  /** Erro ao executar o arquivo (as consultas não rodam se houver). */
  error: PythonError | null;
  /** Uma resposta por consulta, na mesma ordem. */
  results: QueryResult[];
}

/** Falhas do lado do jogo, não do código do jogador. */
export type PythonOutcome =
  | { kind: 'done'; response: PythonResponse }
  /** Passou do tempo limite (provável laço infinito). O worker é reiniciado. */
  | { kind: 'timeout'; seconds: number }
  /** O Python não carregou ou o worker caiu. */
  | { kind: 'crash'; message: string };

/**
 * Variação do erro para escolher a explicação mais específica
 * (chave `Tipo.variação` em content/errors/python.json).
 */
export function pythonErrorVariant(error: PythonError): string | null {
  const { type, message } = error;
  if (type === 'TypeError') {
    if (message.startsWith('unsupported operand') || message.startsWith('can only concatenate')) {
      return 'operand';
    }
    if (/takes \d+ positional argument|missing \d+ required positional argument/.test(message)) {
      return 'arguments';
    }
    if (message.includes('object is not callable')) return 'not_callable';
    if (message.includes('has no len()')) return 'len';
  }
  if (type === 'SyntaxError') {
    if (message.startsWith("expected ':'")) return 'colon';
    if (/was never closed|unterminated string/.test(message)) return 'unclosed';
    if (message.includes("Maybe you meant '==' or ':='")) return 'assign';
  }
  if (type === 'IndentationError') {
    if (message.startsWith('expected an indented block')) return 'expected';
    if (message.startsWith('unexpected indent')) return 'unexpected';
  }
  return null;
}

/** Variações com explicação própria (`Tipo.variação`). */
export const PYTHON_ERROR_VARIANT_KEYS = [
  'TypeError.operand',
  'TypeError.arguments',
  'TypeError.not_callable',
  'TypeError.len',
  'SyntaxError.colon',
  'SyntaxError.unclosed',
  'SyntaxError.assign',
  'IndentationError.expected',
  'IndentationError.unexpected',
] as const;

/** Exceções que precisam de explicação no conteúdo (as demais usam a genérica). */
export const KNOWN_PYTHON_ERRORS = [
  'SyntaxError',
  'IndentationError',
  'NameError',
  'TypeError',
  'ValueError',
  'ZeroDivisionError',
  'IndexError',
  'KeyError',
  'AttributeError',
  'RecursionError',
  'UnboundLocalError',
  'EntradaNaoSuportada',
] as const;
