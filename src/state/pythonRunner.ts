import { createPythonRunner, type PythonRunner } from '@sim/python';
import { createBrowserPythonWorker } from '@sim/python/browserWorker';

let runner: PythonRunner | null = null;

/** Python do jogo: um worker só, criado na primeira tarefa de Python (o Pyodide tem ~10 MB). */
export function getPythonRunner(): PythonRunner {
  runner ??= createPythonRunner(createBrowserPythonWorker);
  return runner;
}
