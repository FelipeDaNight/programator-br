import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { explainTerminalError } from '@core/terminalErrors';
import {
  checkGuidedStep,
  checkValidators,
  createMissionShell,
  isShellState,
  isShellValidator,
} from '@core/validators/shell';
import type { ValidatorResult } from '@core/validators/types';
import { createTerminalSession, type TerminalSession } from '@sim/terminal';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { STAGE_LABEL } from '../labels';
import { NetworkStatus } from '../network/NetworkStatus';
import { RichText } from '../RichText';
import { TerminalView } from '../terminal/TerminalView';

const SANDBOX = 'sandbox';

type ShellMission = Mission & { initialState: { kind: 'terminal' | 'network' } };

/**
 * Terminal de teste (só em desenvolvimento): abre o terminal livre ou o
 * estado inicial de uma missão de terminal ou de rede e mostra os validadores
 * ao vivo (e, na rede, a configuração de cada equipamento).
 */
export function TerminalPlayground({
  content,
  onClose,
}: {
  content: GameContent;
  onClose: () => void;
}) {
  const missions = content.missions.filter((m): m is ShellMission => isShellState(m.initialState));
  const [selected, setSelected] = useState(SANDBOX);
  const [resets, setResets] = useState(0);
  const mission = missions.find((m) => m.id === selected) ?? null;

  const session = useMemo(
    () => {
      const { state, registry } = createMissionShell(
        mission ? mission.initialState : content.sandbox.terminal,
      );
      return createTerminalSession(state, registry);
    },
    // `resets` recria a sessão do zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mission, resets, content],
  );
  const explain = useMemo(
    () => (error: Parameters<typeof explainTerminalError>[0]) =>
      explainTerminalError(error, content.errorExplanations),
    [content],
  );

  return (
    <div className="playground" role="dialog" aria-label="Terminal de teste">
      <header className="playground-bar">
        <strong>Terminal de teste</strong>
        <select
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
          }}
          aria-label="Estado inicial"
        >
          <option value={SANDBOX}>Terminal livre</option>
          {missions.map((m) => (
            <option key={m.id} value={m.id}>
              {STAGE_LABEL[m.stage]}: {m.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setResets((n) => n + 1);
          }}
        >
          Reiniciar
        </button>
        <button type="button" onClick={onClose}>
          Fechar
        </button>
      </header>
      <div className="playground-body">
        <TerminalView key={`${selected}:${String(resets)}`} session={session} explain={explain} />
        {mission && <MissionStatus mission={mission} session={session} />}
      </div>
    </div>
  );
}

function MissionStatus({ mission, session }: { mission: ShellMission; session: TerminalSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const solution =
    mission.stage !== 'demo' && mission.solution && 'commands' in mission.solution
      ? mission.solution.commands
      : null;

  return (
    <aside className="playground-status">
      <h2>{mission.title}</h2>
      <p className="playground-ticket">{mission.ticket.summary}</p>

      {mission.stage === 'demo' && (
        <ol className="playground-checks">
          {mission.script.map((step, i) => (
            <li key={i}>
              <RichText text={step.say} />
              {step.action?.type === 'command' && (
                <code className="playground-cmd">{step.action.input}</code>
              )}
            </li>
          ))}
        </ol>
      )}

      {mission.stage === 'guided' && (
        <ol className="playground-checks">
          {mission.steps.map((step, i) => (
            <Check
              key={step.id}
              label={step.instruction}
              result={checkGuidedStep(mission.steps, i, state)}
            />
          ))}
        </ol>
      )}

      {mission.stage === 'challenge' && (
        <ol className="playground-checks">
          {checkValidators(mission.validators.filter(isShellValidator), state).map((r, i) => (
            <Check key={i} label={`Validador ${String(i + 1)}`} result={r} />
          ))}
        </ol>
      )}

      {state.network && <NetworkStatus network={state.network} />}

      {solution && (
        <details>
          <summary>Gabarito</summary>
          <pre>{solution.join('\n')}</pre>
        </details>
      )}
    </aside>
  );
}

function Check({ label, result }: { label: string; result: ValidatorResult }) {
  return (
    <li className={result.passed ? 'playground-pass' : 'playground-fail'}>
      <span aria-hidden>{result.passed ? '✓' : '•'}</span> <RichText text={label} />
      {!result.passed && (
        <small>
          <RichText text={result.message} />
        </small>
      )}
    </li>
  );
}
