/**
 * Motor Python: carrega o avaliador (harness.py) num Pyodide já iniciado e
 * responde pedidos. Roda no Web Worker do jogo e, nos testes, direto no Node.
 */
import harness from './harness.py?raw';
import type { PythonRequest, PythonResponse } from './protocol';

/** O pedaço da API do Pyodide que usamos. */
export interface PyodideLike {
  runPython: (code: string) => unknown;
  globals: { get: (name: string) => unknown };
}

export interface PythonEngine {
  handle: (request: PythonRequest) => PythonResponse;
}

export function createPythonEngine(pyodide: PyodideLike): PythonEngine {
  pyodide.runPython(harness);
  const evaluate = pyodide.globals.get('avaliar') as (json: string) => string;
  return {
    handle: (request) => JSON.parse(evaluate(JSON.stringify(request))) as PythonResponse,
  };
}
