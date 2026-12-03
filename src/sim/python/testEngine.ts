/** Só para testes: o mesmo motor do jogo, com o Pyodide rodando no Node. */
import { loadPyodide } from 'pyodide';
import { createPythonEngine, type PythonEngine, type PyodideLike } from './engine';

let engine: Promise<PythonEngine> | null = null;

export function loadTestEngine(): Promise<PythonEngine> {
  engine ??= loadPyodide().then((pyodide) => createPythonEngine(pyodide as unknown as PyodideLike));
  return engine;
}
