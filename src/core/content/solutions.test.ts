/**
 * Toda missão de terminal precisa ter solução: o gabarito passa em todos os
 * validadores, o estado inicial não passa, e as demonstrações rodam sem erro.
 */
import {
  checkTerminal,
  checkTerminalStep,
  isTerminalValidator,
  shellFromInitialState,
} from '@core/validators/terminal';
import { execute, type ShellState } from '@sim/terminal';
import { describe, expect, it } from 'vitest';
import { getBundledContent } from './bundledContent';
import type { Mission } from './schemas';

const result = getBundledContent();
if (!result.ok) throw new Error('conteúdo inválido');
const terminalMissions = result.content.missions.filter(
  (m): m is Mission & { initialState: { kind: 'terminal' } } => m.initialState.kind === 'terminal',
);

function initial(mission: (typeof terminalMissions)[number]): ShellState {
  return shellFromInitialState(mission.initialState);
}

/** Roda os comandos e falha se algum produzir erro. */
function runClean(state: ShellState, commands: readonly string[]): ShellState {
  let current = state;
  for (const command of commands) {
    const { state: next, lines } = execute(current, command);
    expect(
      lines.filter((l) => l.stream === 'stderr'),
      `"${command}"`,
    ).toEqual([]);
    current = next;
  }
  return current;
}

describe.each(terminalMissions.map((m) => [m.id, m] as const))('%s', (_id, mission) => {
  if (mission.stage === 'demo') {
    it('o roteiro da demonstração roda sem erros', () => {
      const commands = mission.script.flatMap((s) =>
        s.action?.type === 'command' ? [s.action.input] : [],
      );
      expect(commands.length).toBeGreaterThan(0);
      runClean(initial(mission), commands);
    });
    return;
  }

  it('tem gabarito em comandos', () => {
    expect(mission.solution && 'commands' in mission.solution).toBe(true);
  });

  const commands =
    mission.solution && 'commands' in mission.solution ? mission.solution.commands : [];

  if (mission.stage === 'guided') {
    it('o primeiro passo não começa resolvido', () => {
      expect(checkTerminalStep(mission.steps, 0, initial(mission)).passed).toBe(false);
    });
    it('o gabarito cumpre todos os passos', () => {
      const final = runClean(initial(mission), commands);
      mission.steps.forEach((_step, i) => {
        expect(checkTerminalStep(mission.steps, i, final), `passo ${i}`).toMatchObject({
          passed: true,
        });
      });
    });
  } else {
    const validators = mission.validators.filter(isTerminalValidator);
    it('o estado inicial não passa', () => {
      expect(checkTerminal(validators, initial(mission)).every((r) => r.passed)).toBe(false);
    });
    it('o gabarito passa em todos os validadores', () => {
      const final = runClean(initial(mission), commands);
      expect(checkTerminal(validators, final).filter((r) => !r.passed)).toEqual([]);
    });
  }
});
