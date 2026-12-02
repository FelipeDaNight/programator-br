import { defaultRegistry, type CommandRegistry } from './commands';
import { err } from './commands/types';
import { expandGlob, hasGlob } from './glob';
import { lex, wordText, type Word } from './lexer';
import { resolvePath } from './path';
import { closestName, WINDOWS_EQUIVALENTS } from './suggest';
import type { HistoryEntry, OutputLine, ShellNetwork, ShellState } from './types';
import { fromTree, isDir, type FsTreeInput } from './vfs';

export interface ShellOptions {
  fs: FsTreeInput;
  cwd: string;
  user: string;
  host?: string;
  home?: string;
  network?: ShellNetwork;
}

export function createShell({
  fs,
  cwd,
  user,
  host = 'pc-ti',
  home,
  network,
}: ShellOptions): ShellState {
  const vfs = fromTree(fs);
  const homeDir = home ?? `/home/${user}`;
  return {
    vfs,
    cwd: isDir(vfs, cwd) ? cwd : '/',
    previousCwd: null,
    user,
    host,
    home: homeDir,
    history: [],
    network: network ?? null,
  };
}

export interface ExecuteResult {
  state: ShellState;
  lines: OutputLine[];
  /** A interface deve limpar a tela antes de mostrar `lines`. */
  clear: boolean;
}

/** `~` e `~/...` fora de aspas viram a pasta pessoal. */
function expandTilde(word: Word, home: string): Word {
  const first = word[0];
  const second = word[1];
  if (first?.ch === '~' && !first.quoted && (second === undefined || second.ch === '/')) {
    return [...Array.from(home).map((ch) => ({ ch, quoted: true })), ...word.slice(1)];
  }
  return word;
}

function expandWords(state: ShellState, words: Word[]): string[] {
  const out: string[] = [];
  for (const raw of words) {
    const word = expandTilde(raw, state.home);
    if (hasGlob(word)) {
      const matches = expandGlob(state.vfs, state.cwd, state.home, word);
      out.push(...(matches.length > 0 ? matches : [wordText(word)]));
    } else {
      out.push(wordText(word));
    }
  }
  return out;
}

function commandNotFound(name: string, registry: CommandRegistry): OutputLine {
  const params: Record<string, string> = { command: name };
  const windows = WINDOWS_EQUIVALENTS[name.toLowerCase()];
  if (windows) params.windows = windows;
  else {
    const suggestion = closestName(name, Object.keys(registry));
    if (suggestion) params.suggestion = suggestion;
  }
  return err(`${name}: command not found`, 'command_not_found', params);
}

/** Executa uma linha digitada (pode ter vários comandos com `;` e `&&`). */
export function execute(
  state: ShellState,
  input: string,
  registry: CommandRegistry = defaultRegistry,
): ExecuteResult {
  if (input.trim() === '') return { state, lines: [], clear: false };

  const lexed = lex(input);
  if (!lexed.ok) {
    const text =
      lexed.code === 'unclosed_quote'
        ? `bash: unexpected EOF while looking for matching \`${lexed.token}'`
        : lexed.code === 'syntax_error'
          ? `bash: syntax error near unexpected token \`${lexed.token}'`
          : `bash: '${lexed.token}' não é suportado neste terminal`;
    return { state, lines: [err(text, lexed.code, { token: lexed.token })], clear: false };
  }

  let current = state;
  const lines: OutputLine[] = [];
  let clear = false;
  let lastExit = 0;

  for (const { op, line } of lexed.pipeline.commands) {
    if (op === '&&' && lastExit !== 0) continue;
    const [name = '', ...args] = expandWords(current, line.words);
    const spec = registry[name];

    let exitCode: number;
    let targets: string[] = [];
    if (!spec) {
      lines.push(commandNotFound(name, registry));
      exitCode = 127;
    } else {
      const result = spec.run({ state: current, args, name, registry });
      if (result.clear) {
        clear = true;
        lines.length = 0;
      }
      const owner = spec.name;
      lines.push(
        ...result.lines.map((l) => (l.error ? { ...l, error: { ...l.error, command: owner } } : l)),
      );
      exitCode = result.exitCode;
      targets = result.targets ?? [];
      if (result.state) current = { ...current, ...result.state };
    }

    const entry: HistoryEntry = {
      seq: current.history.length + 1,
      input,
      command: spec?.name ?? name,
      args,
      targets,
      exitCode,
      vfsAfter: current.vfs,
      cwdAfter: current.cwd,
      networkAfter: current.network,
    };
    current = { ...current, history: [...current.history, entry] };
    lastExit = exitCode;
  }

  return { state: current, lines, clear };
}

/** Resolve um caminho como o shell faria a partir do estado atual. */
export const resolveIn = (state: ShellState, path: string) =>
  resolvePath(state.cwd, path, state.home);
