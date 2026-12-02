import type { Vfs } from './vfs';

/** Erros do terminal: a mensagem segue o bash; a explicação em português vem do conteúdo. */
export const TERMINAL_ERROR_CODES = [
  'not_found',
  'already_exists',
  'not_a_directory',
  'is_a_directory',
  'move_into_itself',
  'same_file',
  'overwrite_dir_with_file',
  'target_not_directory',
  'missing_operand',
  'missing_destination',
  'invalid_option',
  'too_many_arguments',
  'command_not_found',
  'omitting_directory',
  'dangerous_root',
  'unclosed_quote',
  'unsupported_syntax',
  'syntax_error',
] as const;

export type TerminalErrorCode = (typeof TERMINAL_ERROR_CODES)[number];

export interface TerminalError {
  code: TerminalErrorCode;
  /**
   * Parâmetros para a explicação. Convenções:
   * - `path`, `command`, `option`, `token`: o que causou o erro;
   * - `suggestion`: nome parecido que existe ("você quis dizer...?");
   * - `caseMatch`: nome que existe com maiúsculas/minúsculas diferentes;
   * - `windows`: o equivalente Linux de um comando do Windows (dir → ls).
   */
  params: Readonly<Record<string, string>>;
  /** Comando que gerou o erro (preenchido pelo shell): escolhe explicações específicas. */
  command?: string;
}

export type SpanStyle = 'dir' | 'file' | 'muted' | 'accent';

export interface OutputLine {
  stream: 'stdout' | 'stderr';
  text: string;
  /** Trechos com estilo (ex.: pastas em azul no ls). Se ausente, `text` puro. */
  spans?: readonly { text: string; style?: SpanStyle }[];
  error?: TerminalError;
}

/** Um comando já interpretado, guardado para os validadores. */
export interface HistoryEntry {
  seq: number;
  input: string;
  command: string;
  /** Argumentos depois da expansão (curingas, ~, aspas). */
  args: readonly string[];
  /** Caminhos absolutos em que o comando atuou (ex.: a pasta listada pelo ls). */
  targets: readonly string[];
  exitCode: number;
  /** Estado logo depois do comando (o VFS é imutável, então é barato guardar). */
  vfsAfter: Vfs;
  cwdAfter: string;
}

export interface ShellState {
  vfs: Vfs;
  cwd: string;
  previousCwd: string | null;
  user: string;
  host: string;
  home: string;
  history: readonly HistoryEntry[];
}
