import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { explainPythonError, explainPythonOutcome } from '@core/pythonErrors';
import { isPythonValidator, planPythonCheck, planPythonStep } from '@core/validators/python';
import type { ValidatorResult } from '@core/validators/types';
import type { PythonOutcome, PythonQuery, PythonResponse, PythonStatus } from '@sim/python';
import { getPythonRunner } from '@state/pythonRunner';
import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react';
import { STAGE_LABEL } from '../labels';
import { RichText } from '../RichText';

/** Monaco é grande: só baixa quando esta tela abre. */
const CodeEditor = lazy(() => import('../code/CodeEditor'));

const FREE = 'livre';
const FREE_CODE = '# Python livre: escreva e aperte Ctrl+Enter\nprint("Olá, plantão!")\n';

type PythonMission = Mission & { initialState: { kind: 'python' } };

const STATUS_LABEL: Record<PythonStatus, string> = {
  loading: 'Carregando o Python… (na primeira vez pode levar alguns segundos)',
  ready: 'Python pronto',
  failed: 'O Python não carregou',
};

/** Código inicial: o da missão, ou o último passo da demonstração. */
function initialCode(mission: PythonMission | null): string {
  if (!mission) return FREE_CODE;
  if (mission.stage === 'demo') {
    const codes = mission.script.flatMap((s) => (s.action?.type === 'code' ? [s.action.code] : []));
    return codes.at(-1) ?? mission.initialState.starterCode;
  }
  return mission.initialState.starterCode;
}

interface Output {
  outcome: PythonOutcome;
  checks: { label: string; result: ValidatorResult }[];
}

/**
 * Python de teste (só em desenvolvimento): editor, saída com erros
 * explicados e os validadores de uma missão de Python.
 */
export function PythonPlayground({
  content,
  onClose,
}: {
  content: GameContent;
  onClose: () => void;
}) {
  const runner = getPythonRunner();
  const status = useSyncExternalStore(runner.subscribe, runner.status);
  const missions = content.missions.filter(
    (m): m is PythonMission => m.initialState.kind === 'python',
  );
  const [selected, setSelected] = useState(FREE);
  const mission = missions.find((m) => m.id === selected) ?? null;
  const [code, setCode] = useState(FREE_CODE);
  /** Cópia síncrona do código: Ctrl+Enter logo depois de digitar não pode rodar a versão antiga. */
  const codeRef = useRef(FREE_CODE);
  const updateCode = (next: string) => {
    codeRef.current = next;
    setCode(next);
  };
  const [output, setOutput] = useState<Output | null>(null);
  const [running, setRunning] = useState(false);

  const choose = (id: string) => {
    setSelected(id);
    updateCode(initialCode(missions.find((m) => m.id === id) ?? null));
    setOutput(null);
  };

  const inspect = async (code: string, queries: PythonQuery[]) => {
    const outcome = await runner.request({ type: 'inspect', code, queries });
    return outcome.kind === 'done' ? outcome.response : null;
  };

  const run = async () => {
    if (running) return;
    setRunning(true);
    const code = codeRef.current;
    const outcome = await runner.request({ type: 'run', code });
    const checks: Output['checks'] = [];
    if (outcome.kind === 'done' && mission?.stage === 'guided') {
      for (const step of mission.steps) {
        const plan = planPythonStep(step);
        const response = await inspect(code, plan.queries);
        if (response) checks.push({ label: step.instruction, result: plan.interpret(response) });
      }
    } else if (outcome.kind === 'done' && mission?.stage === 'challenge') {
      const plan = planPythonCheck(mission.validators.filter(isPythonValidator));
      const response = await inspect(code, plan.queries);
      if (response) {
        plan.interpret(response).forEach((result, i) => {
          checks.push({ label: `Validador ${String(i + 1)}`, result });
        });
      }
    }
    setOutput({ outcome, checks });
    setRunning(false);
  };

  return (
    <div className="playground" role="dialog" aria-label="Python de teste">
      <header className="playground-bar">
        <strong>Python de teste</strong>
        <small className={`python-status python-status--${status}`}>{STATUS_LABEL[status]}</small>
        <select
          value={selected}
          onChange={(e) => {
            choose(e.target.value);
          }}
          aria-label="Código inicial"
        >
          <option value={FREE}>Python livre</option>
          {missions.map((m) => (
            <option key={m.id} value={m.id}>
              {STAGE_LABEL[m.stage]}: {m.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            choose(selected);
          }}
        >
          Reiniciar
        </button>
        <button type="button" onClick={() => void run()} disabled={running}>
          {running ? 'Executando…' : 'Executar (Ctrl+Enter)'}
        </button>
        <button type="button" onClick={onClose}>
          Fechar
        </button>
      </header>
      <div className="playground-body">
        <div className="python-main">
          <div className="python-editor">
            <Suspense fallback={<p className="python-loading">Carregando o editor…</p>}>
              <CodeEditor value={code} onChange={updateCode} onRun={() => void run()} />
            </Suspense>
          </div>
          <OutputPanel output={output} content={content} />
        </div>
        {mission && (
          <aside className="playground-status">
            <h2>{mission.title}</h2>
            <p className="playground-ticket">{mission.ticket.summary}</p>
            {output && output.checks.length > 0 ? (
              <ol className="playground-checks">
                {output.checks.map(({ label, result }, i) => (
                  <li key={i} className={result.passed ? 'playground-pass' : 'playground-fail'}>
                    <span aria-hidden>{result.passed ? '✓' : '•'}</span> <RichText text={label} />
                    {!result.passed && (
                      <small>
                        <RichText text={result.message} />
                      </small>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="playground-ticket">Execute o código para ver os validadores.</p>
            )}
            {mission.stage !== 'demo' && mission.solution && 'code' in mission.solution && (
              <details>
                <summary>Gabarito</summary>
                <pre>{mission.solution.code}</pre>
              </details>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

function OutputPanel({ output, content }: { output: Output | null; content: GameContent }) {
  if (!output) {
    return <pre className="python-output python-output--empty">A saída aparece aqui.</pre>;
  }
  const { outcome } = output;
  if (outcome.kind !== 'done') {
    return (
      <div className="python-output">
        <p className="python-explain">
          <RichText text={explainPythonOutcome(outcome, content.errorExplanations)} />
        </p>
      </div>
    );
  }
  const { stdout, error }: PythonResponse = outcome.response;
  return (
    <div className="python-output" role="log">
      {stdout && <pre>{stdout}</pre>}
      {error && (
        <>
          <pre className="python-traceback">{error.traceback}</pre>
          {explainPythonError(error, content.errorExplanations).map((line, i) => (
            <p key={i} className="python-explain">
              ↳ <RichText text={line} />
            </p>
          ))}
        </>
      )}
      {!stdout && !error && <pre className="python-output--empty">(nenhuma saída)</pre>}
    </div>
  );
}
