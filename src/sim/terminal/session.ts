/**
 * Sessão de terminal: a interface que a UI consome. Mantém o estado do shell
 * e o histórico de linhas digitadas (↑/↓). Trocar a renderização (ex.: xterm.js)
 * não exige mudar nada aqui.
 */
import { defaultRegistry, type CommandRegistry } from './commands';
import { complete, type Completion } from './completion';
import { withTilde } from './path';
import { execute, type ExecuteResult } from './shell';
import type { ShellState } from './types';

/** Funções soltas (sem `this`): podem ser passadas direto, ex.: para useSyncExternalStore. */
export interface TerminalSession {
  prompt: () => string;
  execute: (input: string) => Omit<ExecuteResult, 'state'>;
  complete: (input: string, cursor: number) => Completion;
  /** Linhas digitadas, da mais antiga para a mais recente. */
  inputHistory: () => readonly string[];
  getState: () => ShellState;
  /** Avisa quando o estado muda (depois de cada execução). */
  subscribe: (listener: (state: ShellState) => void) => () => void;
}

export function formatPrompt(state: ShellState): string {
  return `${state.user}@${state.host}:${withTilde(state.cwd, state.home)}$`;
}

export function createTerminalSession(
  initial: ShellState,
  registry: CommandRegistry = defaultRegistry,
): TerminalSession {
  let state = initial;
  const inputs: string[] = [];
  const listeners = new Set<(s: ShellState) => void>();

  return {
    prompt: () => formatPrompt(state),
    execute: (input) => {
      if (input.trim() !== '' && inputs.at(-1) !== input) inputs.push(input);
      const result = execute(state, input, registry);
      state = result.state;
      for (const listener of listeners) listener(state);
      return { lines: result.lines, clear: result.clear };
    },
    complete: (input, cursor) => complete(state, registry, input, cursor),
    inputHistory: () => inputs,
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
