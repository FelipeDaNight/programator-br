/**
 * Validação das missões que usam o terminal (arquivos e rede): um ponto
 * único para a missão guiada, o chamado e o terminal de teste.
 */
import type { GuidedStep, InitialState, Validator } from '@core/content/schemas';
import { createNetwork, networkRegistry } from '@sim/network';
import { createShell, defaultRegistry, type CommandRegistry, type ShellState } from '@sim/terminal';
import { checkNetwork, isNetworkValidator, type NetworkValidator } from './network';
import { checkCommandRan, checkFs, isTerminalValidator, type TerminalValidator } from './terminal';
import { fail, mistake as mistakeResult, type ValidatorResult } from './types';

export type ShellValidator = TerminalValidator | NetworkValidator;

export function isShellValidator(validator: Validator): validator is ShellValidator {
  return isTerminalValidator(validator) || isNetworkValidator(validator);
}

type ShellMissionState = Extract<InitialState, { kind: 'terminal' | 'network' }>;

export function isShellState(state: InitialState): state is ShellMissionState {
  return state.kind === 'terminal' || state.kind === 'network';
}

/** Usuário do terminal nas missões de rede. */
const NETWORK_USER = 'tecnico';

/** Shell no estado inicial da missão, e os comandos que ele aceita. */
export function createMissionShell(initial: ShellMissionState): {
  state: ShellState;
  registry: CommandRegistry;
} {
  if (initial.kind === 'terminal') {
    return {
      state: createShell({ fs: initial.fs, cwd: initial.cwd, user: initial.user }),
      registry: defaultRegistry,
    };
  }
  const home = `/home/${NETWORK_USER}`;
  return {
    state: createShell({
      fs: { home: { [NETWORK_USER]: {} } },
      cwd: home,
      user: NETWORK_USER,
      host: initial.sessionHost,
      network: { state: createNetwork(initial), sessionHost: initial.sessionHost },
    }),
    registry: networkRegistry,
  };
}

function checkOne(
  v: ShellValidator,
  all: readonly ShellValidator[],
  state: ShellState,
): ValidatorResult {
  if (isNetworkValidator(v)) return checkNetwork(v, state);
  if (v.type !== 'command_ran') return checkFs(v, state.vfs, state.home);
  const others = all.filter((o) => o.type !== 'command_ran');
  return checkCommandRan(
    v,
    (snapshot) => others.every((o) => checkOne(o, all, snapshot).passed),
    state,
  );
}

/**
 * Avalia validadores de terminal e de rede. `afterOthers` em `command_ran`
 * se refere aos demais validadores desta mesma lista.
 */
export function checkValidators(
  validators: readonly ShellValidator[],
  state: ShellState,
): ValidatorResult[] {
  return validators.map((v) => checkOne(v, validators, state));
}

/**
 * Avalia o passo `index` de uma missão guiada. Os passos anteriores contam
 * como "os demais" para `afterOthers`. Um erro comum detectado reprova o passo
 * com o feedback específico dele, mesmo que o validador principal passe
 * (ex.: os .log foram para `logs`, mas o `notas.txt` foi junto).
 */
export function checkGuidedStep(
  steps: readonly GuidedStep[],
  index: number,
  state: ShellState,
): ValidatorResult {
  const step = steps[index];
  if (!step || !isShellValidator(step.validator)) return fail('Este passo não usa o terminal.');
  for (const mistake of step.commonMistakes) {
    if (!isShellValidator(mistake.detector)) continue;
    if (checkValidators([mistake.detector], state)[0]?.passed) {
      return mistakeResult(mistake.message, mistake.concept ?? step.validator.concept);
    }
  }
  const validators = steps
    .slice(0, index + 1)
    .map((s) => s.validator)
    .filter(isShellValidator);
  return checkValidators(validators, state).at(-1) ?? fail('Passo inválido.');
}
