/**
 * Toda missão de terminal e de rede precisa ter solução: o gabarito passa em
 * todos os validadores, o estado inicial não passa, e as demonstrações rodam
 * como o roteiro diz (só falha o que está marcado com `expectFailure`).
 */
import {
  checkGuidedStep,
  checkValidators,
  createMissionShell,
  isShellState,
  isShellValidator,
} from '@core/validators/shell';
import { execute, type ShellState } from '@sim/terminal';
import { describe, expect, it } from 'vitest';
import { getBundledContent } from './bundledContent';

const result = getBundledContent();
if (!result.ok) throw new Error('conteúdo inválido');
const content = result.content;
const missions = content.missions.filter((m) => isShellState(m.initialState));

function shellOf(initial: (typeof missions)[number]['initialState']) {
  if (!isShellState(initial)) throw new Error('missão sem terminal');
  return createMissionShell(initial);
}

/** Roda os comandos; cada um deve falhar só se `expectFailure`. */
function runAll(
  initial: (typeof missions)[number]['initialState'],
  commands: readonly { input: string; expectFailure?: boolean | undefined }[],
): ShellState {
  const { state, registry } = shellOf(initial);
  let current = state;
  for (const { input, expectFailure = false } of commands) {
    const { state: next, lines } = execute(current, input, registry);
    const failed = next.history.at(-1)?.exitCode !== 0;
    expect(failed, `"${input}" ${expectFailure ? 'deveria falhar' : 'falhou'}`).toBe(expectFailure);
    if (!expectFailure)
      expect(
        lines.filter((l) => l.error),
        `"${input}"`,
      ).toEqual([]);
    current = next;
  }
  return current;
}

describe.each(missions.map((m) => [m.id, m] as const))('%s', (_id, mission) => {
  if (mission.stage === 'demo') {
    it('o roteiro da demonstração roda como descrito', () => {
      const commands = mission.script.flatMap((s) =>
        s.action?.type === 'command' ? [s.action] : [],
      );
      expect(commands.length).toBeGreaterThan(0);
      runAll(mission.initialState, commands);
    });
    return;
  }

  const commands =
    mission.solution && 'commands' in mission.solution
      ? mission.solution.commands.map((input) => ({ input }))
      : [];

  it('tem gabarito em comandos', () => {
    expect(commands.length).toBeGreaterThan(0);
  });

  if (mission.stage === 'guided') {
    it('o primeiro passo não começa resolvido', () => {
      expect(checkGuidedStep(mission.steps, 0, shellOf(mission.initialState).state).passed).toBe(
        false,
      );
    });
    it('o gabarito cumpre todos os passos', () => {
      const final = runAll(mission.initialState, commands);
      mission.steps.forEach((_step, i) => {
        expect(checkGuidedStep(mission.steps, i, final), `passo ${String(i)}`).toMatchObject({
          passed: true,
        });
      });
    });
  } else {
    const validators = mission.validators.filter(isShellValidator);
    it('todos os validadores são de terminal ou rede', () => {
      expect(validators).toHaveLength(mission.validators.length);
    });
    it('o estado inicial não passa', () => {
      const initial = shellOf(mission.initialState).state;
      expect(checkValidators(validators, initial).every((r) => r.passed)).toBe(false);
    });
    it('o gabarito passa em todos os validadores', () => {
      const final = runAll(mission.initialState, commands);
      expect(checkValidators(validators, final).filter((r) => !r.passed)).toEqual([]);
    });
  }
});

describe('modo livre (content/sandbox.json)', () => {
  const { sandbox } = result.content;

  it('o terminal livre começa na pasta do estagiário, com arquivos para praticar', () => {
    const { state, registry } = createMissionShell(sandbox.terminal);
    const { lines } = execute(state, 'ls', registry);
    expect(lines.map((l) => l.text).join(' ')).toContain('leia-me.txt');
  });

  it('a rede do rack dá para configurar e testar do zero', () => {
    const { state, registry } = createMissionShell(sandbox.network);
    let current = state;
    const run = (input: string) => {
      const out = execute(current, input, registry);
      current = out.state;
      return out.state.history.at(-1)?.exitCode;
    };
    expect(run('ping -c 1 192.168.1.20')).not.toBe(0);
    expect(run('ip addr add 192.168.1.50/24 dev eth0')).toBe(0);
    expect(run('ping -c 1 192.168.1.20')).toBe(0);
    expect(run('ping -c 1 10.0.0.10')).not.toBe(0);
    expect(run('ip route add default via 192.168.1.1')).toBe(0);
    expect(run('ping -c 1 10.0.0.10')).toBe(0);
  });
});

describe('erros comuns do terminal e da rede são reconhecidos (e a correção sugerida funciona)', () => {
  function guidedOf(id: string) {
    const mission = content.missionsById.get(id);
    if (mission?.stage !== 'guided') throw new Error(`${id} não é guiada`);
    return mission;
  }
  function stateAfter(id: string, commands: string[]): ShellState {
    const mission = guidedOf(id);
    return runAll(
      mission.initialState,
      commands.map((input) => ({ input })),
    );
  }

  it('term-02: pasta Logs com maiúscula', () => {
    const check = checkGuidedStep(
      guidedOf('term-02-guided').steps,
      0,
      stateAfter('term-02-guided', ['mkdir Logs']),
    );
    expect(check.mistake).toBe(true);
    expect(check.message).toContain('L maiúsculo');
  });

  it('net-02: IP sem máscara vira /32', () => {
    const steps = guidedOf('net-02-guided').steps;
    const check = checkGuidedStep(
      steps,
      0,
      stateAfter('net-02-guided', ['ip addr add 192.168.1.11 dev eth0']),
    );
    expect(check.mistake).toBe(true);
    expect(check.message).toContain('/24');
    const fixed = stateAfter('net-02-guided', [
      'ip addr add 192.168.1.11 dev eth0',
      'ip addr del 192.168.1.11/32 dev eth0',
      'ip addr add 192.168.1.11/24 dev eth0',
    ]);
    expect(checkGuidedStep(steps, 0, fixed).passed).toBe(true);
  });

  it('net-02: gateway apontando para o servidor de impressão', () => {
    const steps = guidedOf('net-02-guided').steps;
    const base = ['ip addr add 192.168.1.11/24 dev eth0', 'ping -c 1 192.168.1.20'];
    const wrong = stateAfter('net-02-guided', [...base, 'ip route add default via 192.168.1.20']);
    const check = checkGuidedStep(steps, 2, wrong);
    expect(check.mistake).toBe(true);
    expect(check.message).toContain('servidor de impressão');
    const fixed = stateAfter('net-02-guided', [
      ...base,
      'ip route add default via 192.168.1.20',
      'ip route replace default via 192.168.1.1',
    ]);
    expect(checkGuidedStep(steps, 2, fixed).passed).toBe(true);
  });
});
