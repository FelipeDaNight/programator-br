import type { OutputLine, ShellState, TerminalError } from '../types';

export interface CommandContext {
  state: ShellState;
  /** Argumentos já expandidos (sem o nome do comando). */
  args: readonly string[];
  /** Nome como foi digitado. */
  name: string;
  registry: CommandRegistry;
}

export interface CommandResult {
  lines: OutputLine[];
  exitCode: number;
  /** Partes do estado que mudaram (vfs, cwd...). */
  state?: Partial<Pick<ShellState, 'vfs' | 'cwd' | 'previousCwd' | 'network'>>;
  /** Caminhos absolutos em que o comando atuou. */
  targets?: string[];
  /** Pede para a interface limpar a tela. */
  clear?: boolean;
}

export interface CommandSpec {
  name: string;
  /** Uma linha em português, para o `ajuda`. */
  summary: string;
  usage: string;
  example?: string;
  /** O que o Tab completa nos argumentos. */
  completes: 'paths' | 'dirs' | 'commands' | 'none';
  /** Nomes alternativos (ex.: help → ajuda). */
  aliases?: readonly string[];
  run: (ctx: CommandContext) => CommandResult;
}

export type CommandRegistry = Readonly<Record<string, CommandSpec>>;

// ─── Ajudantes para escrever comandos ──────────────────────────────────────

export const out = (text: string): OutputLine => ({ stream: 'stdout', text });

export function err(
  text: string,
  code: TerminalError['code'],
  params: Record<string, string> = {},
) {
  return { stream: 'stderr', text, error: { code, params } } satisfies OutputLine;
}

export interface ParsedOptions {
  flags: Set<string>;
  operands: string[];
  /** Primeira opção desconhecida, se houver. */
  invalid: string | null;
}

/** Separa opções curtas (`-rf` = `-r -f`) dos operandos; `--` encerra as opções. */
export function parseOptions(args: readonly string[], allowed: string): ParsedOptions {
  const flags = new Set<string>();
  const operands: string[] = [];
  let invalid: string | null = null;
  let endOfOptions = false;
  for (const arg of args) {
    if (!endOfOptions && arg === '--') {
      endOfOptions = true;
    } else if (!endOfOptions && arg.startsWith('-') && arg.length > 1) {
      for (const flag of arg.slice(1)) {
        if (allowed.includes(flag)) flags.add(flag);
        else invalid ??= flag;
      }
    } else {
      operands.push(arg);
    }
  }
  return { flags, operands, invalid };
}

export function invalidOption(command: string, option: string) {
  return {
    lines: [
      err(`${command}: invalid option -- '${option}'`, 'invalid_option', { command, option }),
    ],
    exitCode: 2,
  };
}
