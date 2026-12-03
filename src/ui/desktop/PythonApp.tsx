import type { GameContent } from '@core/content/validateContent';
import type { PythonOutcome } from '@sim/python';
import { getPythonRunner } from '@state/pythonRunner';
import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react';
import { PythonOutput } from '../code/PythonOutput';
import { PYTHON_STATUS_LABEL } from '../labels';

/** Monaco é grande: só baixa quando o app abre. */
const CodeEditor = lazy(() => import('../code/CodeEditor'));

/** Python livre da área de trabalho (código inicial em content/sandbox.json). */
export function PythonApp({ content, active }: { content: GameContent; active: boolean }) {
  const runner = getPythonRunner();
  const status = useSyncExternalStore(runner.subscribe, runner.status);
  const starter = content.sandbox.python.starterCode;
  const [code, setCode] = useState(starter);
  /** Cópia síncrona: Ctrl+Enter logo depois de digitar não pode rodar a versão antiga. */
  const codeRef = useRef(starter);
  const updateCode = (next: string) => {
    codeRef.current = next;
    setCode(next);
  };
  const [outcome, setOutcome] = useState<PythonOutcome | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    if (running) return;
    setRunning(true);
    setOutcome(await runner.request({ type: 'run', code: codeRef.current }));
    setRunning(false);
  };

  return (
    <div className="desktop-app-body">
      <div className="desktop-toolbar">
        <span>Python</span>
        <small className={`python-status python-status--${status}`}>
          {PYTHON_STATUS_LABEL[status]}
        </small>
        <button
          type="button"
          onClick={() => {
            updateCode(starter);
            setOutcome(null);
          }}
          title="Volta ao código de exemplo"
        >
          Reiniciar
        </button>
        <button
          type="button"
          className="desktop-primary"
          onClick={() => void run()}
          disabled={running}
        >
          {running ? 'Executando…' : 'Executar (Ctrl+Enter)'}
        </button>
      </div>
      <div className="python-main">
        <div className="python-editor">
          <Suspense fallback={<p className="python-loading">Carregando o editor…</p>}>
            <CodeEditor
              value={code}
              onChange={updateCode}
              onRun={() => void run()}
              active={active}
            />
          </Suspense>
        </div>
        <PythonOutput outcome={outcome} content={content} />
      </div>
    </div>
  );
}
