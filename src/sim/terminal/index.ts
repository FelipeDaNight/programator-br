export { basicCommands, createRegistry, defaultRegistry } from './commands';
export type { CommandRegistry, CommandSpec } from './commands';
export { complete, type Completion } from './completion';
export { matchAbsolute } from './glob';
export { caseInsensitiveMatch } from './suggest';
export { basename, dirname, isInside, join, normalize, resolvePath, withTilde } from './path';
export { createTerminalSession, formatPrompt, type TerminalSession } from './session';
export { createShell, execute, resolveIn, type ExecuteResult, type ShellOptions } from './shell';
export {
  TERMINAL_ERROR_CODES,
  type HistoryEntry,
  type OutputLine,
  type ShellNetwork,
  type ShellState,
  type TerminalError,
  type TerminalErrorCode,
} from './types';
export { exists, getNode, isDir, listDir, toTree, walk, type FsTreeInput, type Vfs } from './vfs';
