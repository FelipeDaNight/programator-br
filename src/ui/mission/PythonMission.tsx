import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { recordChallengeCheck, recordGuidedCheck } from '@core/missionRun';
import { isPythonValidator, planPythonCheck, planPythonStep } from '@core/validators/python';
import type { ValidatorResult } from '@core/validators/types';
import type { PythonOutcome, PythonQuery } from '@sim/python';
import { getPythonRunner } from '@state/pythonRunner';
import { lazy, Suspense, useRef, useState, useSyncExternalStore } from 'react';
import { PythonOutput } from '../code/PythonOutput';
import { PYTHON_STATUS_LABEL } from '../labels';
import { MissionPanel } from './MissionPanel';
import { useMissionRun } from './useMissionRun';

const CodeEditor = lazy(() => import('../code/CodeEditor'));

/** Missão de Python: editor e saída à esquerda, painel do chamado à direita. */
export function PythonMission({
  mission,
  content,
  active,
  onClose,
  onRestart,
}: {
  mission: Mission;
  content: GameContent;
  active: boolean;
  onClose: () => void;
  onRestart: () => void;
}) {
  if (mission.initialState.kind !== 'python') throw new Error(`${mission.id} não usa Python`);
  const starter = mission.initialState.starterCode;
  const runner = getPythonRunner();
  const status = useSyncExternalStore(runner.subscribe, runner.status);
  const run = useMissionRun(mission, content, active);

  const [code, setCode] = useState(starter);
  /** Cópia síncrona: Ctrl+Enter logo depois de digitar não pode rodar a versão antiga. */
  const codeRef = useRef(starter);
  const updateCode = (next: string) => {
    codeRef.current = next;
    setCode(next);
  };
  const [outcome, setOutcome] = useState<PythonOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoShown, setDemoShown] = useState(0);
  const isDemo = mission.stage === 'demo';
  const locked = isDemo || run.completion !== null;

  const inspect = async (source: string, queries: PythonQuery[]) => {
    const result = await runner.request({ type: 'inspect', code: source, queries });
    return result.kind === 'done' ? result.response : null;
  };

  /** Guiada: confere os passos a partir do atual, parando no primeiro que falha. */
  const checkSteps = async (source: string) => {
    if (mission.stage !== 'guided') return;
    const results: ValidatorResult[] = [];
    for (let i = run.progress.current; i < mission.steps.length; i++) {
      const step = mission.steps[i];
      if (!step) break;
      const plan = planPythonStep(step);
      const response = await inspect(source, plan.queries);
      if (!response) return;
      const result = plan.interpret(response);
      results.push(result);
      if (!result.passed) break;
    }
    run.update((progress) => recordGuidedCheck(progress, { results, attempt: true }));
  };

  /** Executar: mostra a saída e, na guiada, confere os passos. */
  const execute = async () => {
    if (busy) return;
    setBusy(true);
    const source = codeRef.current;
    const result = await runner.request({ type: 'run', code: source });
    setOutcome(result);
    if (result.kind === 'done' && !run.completion) await checkSteps(source);
    setBusy(false);
  };

  /** Chamado: roda o código e confere todos os validadores. */
  const deliver = async () => {
    if (mission.stage !== 'challenge') return;
    setBusy(true);
    const source = codeRef.current;
    const result = await runner.request({ type: 'run', code: source });
    setOutcome(result);
    const plan = planPythonCheck(mission.validators.filter(isPythonValidator));
    const response = result.kind === 'done' ? await inspect(source, plan.queries) : null;
    if (response) {
      run.update((progress) => recordChallengeCheck(progress, plan.interpret(response)));
    }
    setBusy(false);
  };

  /** Volta um passo: o código fica como estava naquele passo e a saída some. */
  const demoBack = () => {
    if (mission.stage !== 'demo' || demoShown <= 1) return;
    const shown = demoShown - 1;
    const codes = mission.script
      .slice(0, shown)
      .flatMap((s) => (s.action?.type === 'code' ? [s.action.code] : []));
    updateCode(codes.at(-1) ?? starter);
    setOutcome(null);
    setDemoShown(shown);
  };

  const demoNext = async () => {
    if (mission.stage !== 'demo') return;
    const step = mission.script[demoShown];
    if (!step) return;
    setDemoShown(demoShown + 1);
    if (step.action?.type === 'code') updateCode(step.action.code);
    if (step.action?.type === 'run_code') {
      setBusy(true);
      setOutcome(await runner.request({ type: 'run', code: codeRef.current }));
      setBusy(false);
    }
  };

  return (
    <div className="mission">
      <div className="mission-work">
        <div className="desktop-toolbar">
          <span>Python</span>
          <small className={`python-status python-status--${status}`}>
            {PYTHON_STATUS_LABEL[status]}
          </small>
          {!locked && (
            <button
              type="button"
              className="desktop-primary"
              onClick={() => void execute()}
              disabled={busy}
            >
              {busy ? 'Executando…' : 'Executar (Ctrl+Enter)'}
            </button>
          )}
        </div>
        <div className="python-main">
          <div className="python-editor">
            <Suspense fallback={<p className="python-loading">Carregando o editor…</p>}>
              <CodeEditor
                value={code}
                onChange={updateCode}
                onRun={locked ? undefined : () => void execute()}
                readOnly={locked}
                active={active && !locked}
              />
            </Suspense>
          </div>
          <PythonOutput outcome={outcome} content={content} />
        </div>
      </div>
      <MissionPanel
        mission={mission}
        content={content}
        run={run}
        demo={{ shown: demoShown, busy, next: () => void demoNext(), back: demoBack }}
        howToCheck="Execute o código (Ctrl+Enter): eu confiro a cada execução."
        onDeliver={mission.stage === 'challenge' ? () => void deliver() : undefined}
        delivering={busy}
        onClose={onClose}
        onRestart={onRestart}
      />
    </div>
  );
}
