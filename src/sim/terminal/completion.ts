/** Autocompletar (Tab): nomes de comandos e caminhos. Função pura. */
import type { CommandRegistry } from './commands';
import { resolvePath } from './path';
import type { ShellState } from './types';
import { isDir, listDir } from './vfs';

export interface Completion {
  /** Linha nova (ou igual, se não havia o que completar). */
  input: string;
  cursor: number;
  /** Opções quando há mais de uma (para mostrar ao jogador). */
  candidates: string[];
}

function commonPrefix(values: readonly string[]): string {
  if (values.length === 0) return '';
  let prefix = values[0] ?? '';
  for (const value of values) {
    while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

const escapeName = (name: string) => name.replace(/([\s'"\\*?[\]&;|<>])/g, '\\$1');

export function complete(
  state: ShellState,
  registry: CommandRegistry,
  input: string,
  cursor: number,
): Completion {
  const before = input.slice(0, cursor);
  const after = input.slice(cursor);
  const unchanged: Completion = { input, cursor, candidates: [] };

  // Início da palavra atual: depois do último espaço não escapado.
  let start = 0;
  for (let i = 0; i < before.length; i++) {
    if (before[i] === '\\') i++;
    else if (before[i] === ' ' || before[i] === ';' || before[i] === '&') start = i + 1;
  }
  const partial = before.slice(start).replace(/\\(.)/g, '$1');
  const segment = before.slice(0, start).split(/;|&&/).pop() ?? '';
  const isCommandWord = segment.trim() === '';

  const apply = (replacement: string, candidates: string[]): Completion => {
    const newBefore = before.slice(0, start) + replacement;
    return { input: newBefore + after, cursor: newBefore.length, candidates };
  };

  if (isCommandWord) {
    const names = [...new Set(Object.keys(registry))].filter((n) => n.startsWith(partial)).sort();
    if (names.length === 0) return unchanged;
    if (names.length === 1) return apply(`${names[0] ?? ''} `, []);
    return apply(commonPrefix(names), names);
  }

  const commandName = segment.trim().split(/\s+/)[0] ?? '';
  const mode = registry[commandName]?.completes ?? 'paths';
  if (mode === 'none') return unchanged;
  if (mode === 'commands') {
    const names = [...new Set(Object.values(registry).map((s) => s.name))]
      .filter((n) => n.startsWith(partial))
      .sort();
    if (names.length === 1) return apply(`${names[0] ?? ''} `, []);
    return names.length === 0 ? unchanged : apply(commonPrefix(names), names);
  }

  const slash = partial.lastIndexOf('/');
  const dirTyped = slash >= 0 ? partial.slice(0, slash + 1) : '';
  const prefix = slash >= 0 ? partial.slice(slash + 1) : partial;
  const dirAbsolute = resolvePath(state.cwd, dirTyped || '.', state.home);
  const entries = (listDir(state.vfs, dirAbsolute) ?? [])
    .filter((n) => n.startsWith(prefix) && (prefix.startsWith('.') || !n.startsWith('.')))
    .filter((n) => mode !== 'dirs' || isDir(state.vfs, resolvePath(dirAbsolute, n, '/')));
  if (entries.length === 0) return unchanged;

  const decorate = (name: string) =>
    isDir(state.vfs, resolvePath(dirAbsolute, name, '/')) ? `${name}/` : name;

  if (entries.length === 1) {
    const only = decorate(entries[0] ?? '');
    return apply(escapeName(dirTyped) + escapeName(only) + (only.endsWith('/') ? '' : ' '), []);
  }
  return apply(escapeName(dirTyped + commonPrefix(entries)), entries.map(decorate));
}
