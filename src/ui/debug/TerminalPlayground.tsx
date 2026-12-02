import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { explainTerminalError } from '@core/terminalErrors';
import {
  checkTerminal,
  checkTerminalStep,
  isTerminalValidator,
  shellFromInitialState,
} from '@core/validators/terminal';
import type { ValidatorResult } from '@core/validators/types';
import {
  createShell,
  createTerminalSession,
  type ShellState,
  type TerminalSession,
} from '@sim/terminal';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { STAGE_LABEL } from '../labels';
import { RichText } from '../RichText';
import { TerminalView } from '../terminal/TerminalView';

const SANDBOX = 'sandbox';

function sandboxShell(): ShellState {
  return createShell({
    user: 'estagiario',
    home: '/home/estagiario',
    cwd: '/home/estagiario',
    fs: {
      home: {
        estagiario: {
          documentos: { 'leia-me.txt': 'Terminal de teste: pode criar, mover e apagar à vontade.' },
          'app.log': 'INFO iniciado',
          'erro.log': 'ERROR falha',
          'notas.txt': 'lembretes',
        },
      },
    },
  });
}

type TerminalMission = Mission & { initialState: { kind: 'terminal' } };

/**
 * Terminal de teste (só em desenvolvimento): abre o terminal livre ou o
 * estado inicial de uma missão de terminal e mostra os validadores ao vivo.
 */
export function TerminalPlayground({
  content,
  onClose,
}: {
  content: GameContent;
  onClose: () => void;
}) {
  const missions = content.missions.filter(
    (m): m is TerminalMission => m.initialState.kind === 'terminal',
  );
  const [selected, setSelected] = useState(SANDBOX);
  const [resets, setResets] = useState(0);
  const mission = missions.find((m) => m.id === selected) ?? null;

  const session = useMemo(
    () =>
      createTerminalSession(mission ? shellFromInitialState(mission.initialState) : sandboxShell()),
    // `resets` recria a sessão do zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mission, resets],
  );
  const explain = useMemo(
    () => (error: Parameters<typeof explainTerminalError>[0]) =>
      explainTerminalError(error, content.terminalErrors),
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

function MissionStatus({
  mission,
  session,
}: {
  mission: TerminalMission;
  session: TerminalSession;
}) {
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
              result={checkTerminalStep(mission.steps, i, state)}
            />
          ))}
        </ol>
      )}

      {mission.stage === 'challenge' && (
        <ol className="playground-checks">
          {checkTerminal(mission.validators.filter(isTerminalValidator), state).map((r, i) => (
            <Check key={i} label={`Validador ${String(i + 1)}`} result={r} />
          ))}
        </ol>
      )}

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
