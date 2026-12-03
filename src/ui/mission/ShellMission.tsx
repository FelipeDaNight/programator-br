import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { recordChallengeCheck, recordGuidedCheck } from '@core/missionRun';
import {
  checkGuidedStep,
  checkValidators,
  createMissionShell,
  isShellState,
  isShellValidator,
} from '@core/validators/shell';
import type { ValidatorResult } from '@core/validators/types';
import { createTerminalSession, formatPrompt } from '@sim/terminal';
import { useMemo, useRef, useState } from 'react';
import { terminalExplainer } from '../terminal/explain';
import { TerminalView, type TerminalHandle, type TranscriptEntry } from '../terminal/TerminalView';
import { MissionPanel } from './MissionPanel';
import { useMissionRun } from './useMissionRun';

const WELCOME = {
  demo: ['A Rita vai usar o terminal. Acompanhe pelo painel ao lado.'],
  guided: ['Siga os passos do painel. Digite `ajuda` para ver os comandos.'],
  challenge: ['Digite `ajuda` para ver os comandos. Tab completa nomes; ↑ e ↓ repetem comandos.'],
} as const;

/** Missão de terminal ou de rede: terminal à esquerda, painel do chamado à direita. */
export function ShellMission({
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
  /**
   * Base da sessão. Voltar um passo da demonstração recria a sessão do estado
   * inicial e refaz os comandos dos passos anteriores (o simulador é
   * determinístico, então o resultado é o mesmo de antes).
   */
  const [base, setBase] = useState({ key: 0, replay: 0 });
  const { session, transcript } = useMemo(() => {
    if (!isShellState(mission.initialState)) throw new Error(`${mission.id} não usa terminal`);
    const { state, registry } = createMissionShell(mission.initialState);
    const created = createTerminalSession(state, registry);
    const replayed: TranscriptEntry[] = [];
    const script = mission.stage === 'demo' ? mission.script.slice(0, base.replay) : [];
    for (const step of script) {
      if (step.action?.type !== 'command') continue;
      const prompt = formatPrompt(created.getState());
      replayed.push({ prompt, input: step.action.input, ...created.execute(step.action.input) });
    }
    return { session: created, transcript: replayed };
  }, [mission, base]);
  const explain = useMemo(() => terminalExplainer(content), [content]);
  const run = useMissionRun(mission, content, active);
  const terminal = useRef<TerminalHandle>(null);
  const [demoShown, setDemoShown] = useState(0);

  /** Guiada: confere a partir do passo atual depois de cada comando. */
  const onCommand = () => {
    if (mission.stage !== 'guided' || run.completion) return;
    const state = session.getState();
    run.update((progress) => {
      const results: ValidatorResult[] = [];
      for (let i = progress.current; i < mission.steps.length; i++) {
        const result = checkGuidedStep(mission.steps, i, state);
        results.push(result);
        if (!result.passed) break;
      }
      const attempt = (state.history.at(-1)?.exitCode ?? 0) !== 0;
      return recordGuidedCheck(progress, { results, attempt });
    });
  };

  const deliver =
    mission.stage === 'challenge'
      ? () => {
          const results = checkValidators(
            mission.validators.filter(isShellValidator),
            session.getState(),
          );
          run.update((progress) => recordChallengeCheck(progress, results));
        }
      : undefined;

  const demoNext = () => {
    if (mission.stage !== 'demo') return;
    const step = mission.script[demoShown];
    if (!step) return;
    if (step.action?.type === 'command') terminal.current?.run(step.action.input);
    setDemoShown(demoShown + 1);
  };

  const demoBack = () => {
    if (demoShown <= 1) return;
    setBase({ key: base.key + 1, replay: demoShown - 1 });
    setDemoShown(demoShown - 1);
  };

  return (
    <div className="mission">
      <div className="mission-work">
        <TerminalView
          key={base.key}
          ref={terminal}
          transcript={transcript}
          session={session}
          explain={explain}
          welcome={WELCOME[mission.stage]}
          active={active && mission.stage !== 'demo'}
          readOnly={mission.stage === 'demo' || run.completion !== null}
          readOnlyHint={run.completion ? '(chamado resolvido)' : '(só acompanhe)'}
          onCommand={onCommand}
        />
      </div>
      <MissionPanel
        mission={mission}
        content={content}
        run={run}
        demo={{ shown: demoShown, busy: false, next: demoNext, back: demoBack }}
        howToCheck="Confiro sozinha depois de cada comando."
        onDeliver={deliver}
        onClose={onClose}
        onRestart={onRestart}
      />
    </div>
  );
}
