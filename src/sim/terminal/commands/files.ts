import { basename, resolvePath } from '../path';
import { caseInsensitiveMatch } from '../suggest';
import type { OutputLine, ShellState } from '../types';
import {
  copyNode,
  finalDestination,
  getNode,
  isDir,
  listDir,
  makeDir,
  moveNode,
  removeNode,
  writeFile,
  type FsErrorCode,
  type Vfs,
} from '../vfs';
import {
  err,
  invalidOption,
  out,
  parseOptions,
  type CommandContext,
  type CommandResult,
  type CommandSpec,
} from './types';

const resolve = (state: ShellState, typed: string) => resolvePath(state.cwd, typed, state.home);

/** Parâmetros de erro para "não encontrado", com a sugestão de maiúsculas se houver. */
function notFoundParams(state: ShellState, vfs: Vfs, typed: string): Record<string, string> {
  const caseMatch = caseInsensitiveMatch(vfs, state.cwd, state.home, typed);
  return caseMatch ? { path: typed, caseMatch } : { path: typed };
}

const FS_ERROR_TEXT: Record<FsErrorCode, string> = {
  not_found: 'No such file or directory',
  already_exists: 'File exists',
  not_a_directory: 'Not a directory',
  is_a_directory: 'Is a directory',
  move_into_itself: 'Invalid argument',
  same_file: 'are the same file',
  overwrite_dir_with_file: 'cannot overwrite non-directory',
};

// ─── pwd ───────────────────────────────────────────────────────────────────

export const pwd: CommandSpec = {
  name: 'pwd',
  summary: 'Mostra a pasta em que você está',
  usage: 'pwd',
  completes: 'none',
  run: ({ state }) => ({ lines: [out(state.cwd)], exitCode: 0, targets: [state.cwd] }),
};

// ─── ls ────────────────────────────────────────────────────────────────────

function lsEntries(vfs: Vfs, dir: string, all: boolean, long: boolean, user: string): OutputLine[] {
  const names = (listDir(vfs, dir) ?? []).filter((n) => all || !n.startsWith('.'));
  const entries = all ? ['.', '..', ...names] : names;
  if (entries.length === 0) {
    return [{ stream: 'stdout', text: '(vazia)', spans: [{ text: '(vazia)', style: 'muted' }] }];
  }
  const isDirName = (name: string) =>
    name === '.' || name === '..' || isDir(vfs, resolvePath(dir, name, '/'));

  if (long) {
    return entries.map((name) => {
      const node = name === '.' || name === '..' ? null : getNode(vfs, resolvePath(dir, name, '/'));
      const dirEntry = isDirName(name);
      const size = node?.type === 'file' ? node.content.length : 4096;
      const meta = `${dirEntry ? 'drwxr-xr-x' : '-rw-r--r--'} ${user} ${String(size).padStart(5)} `;
      return {
        stream: 'stdout',
        text: meta + name,
        spans: [
          { text: meta, style: 'muted' },
          { text: name, style: dirEntry ? 'dir' : 'file' },
        ],
      };
    });
  }

  const spans = entries.flatMap((name, i) => [
    ...(i > 0 ? [{ text: '  ' }] : []),
    { text: name, style: isDirName(name) ? ('dir' as const) : ('file' as const) },
  ]);
  return [{ stream: 'stdout', text: entries.join('  '), spans }];
}

export const ls: CommandSpec = {
  name: 'ls',
  summary: 'Lista os arquivos e pastas',
  usage: 'ls [-a] [-l] [caminho...]',
  example: 'ls logs',
  completes: 'paths',
  run: ({ state, args }) => {
    const { flags, operands, invalid } = parseOptions(args, 'al');
    if (invalid) return invalidOption('ls', invalid);
    const all = flags.has('a');
    const long = flags.has('l');
    const typedPaths = operands.length > 0 ? operands : ['.'];

    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    const files: string[] = [];
    const dirs: [string, string][] = [];

    for (const typed of typedPaths) {
      const absolute = resolve(state, typed);
      const node = getNode(state.vfs, absolute);
      if (!node) {
        lines.push(
          err(
            `ls: cannot access '${typed}': No such file or directory`,
            'not_found',
            notFoundParams(state, state.vfs, typed),
          ),
        );
        exitCode = 2;
      } else if (node.type === 'file') {
        files.push(typed);
        targets.push(absolute);
      } else {
        dirs.push([typed, absolute]);
        targets.push(absolute);
      }
    }

    if (files.length > 0) {
      lines.push({
        stream: 'stdout',
        text: files.join('  '),
        spans: files.map((f, i) => ({ text: (i > 0 ? '  ' : '') + f, style: 'file' as const })),
      });
    }
    const showHeaders = typedPaths.length > 1;
    dirs.forEach(([typed, absolute], i) => {
      if (showHeaders) {
        if (i > 0 || files.length > 0) lines.push(out(''));
        lines.push(out(`${typed}:`));
      }
      lines.push(...lsEntries(state.vfs, absolute, all, long, state.user));
    });

    return { lines, exitCode, targets };
  },
};

// ─── cd ────────────────────────────────────────────────────────────────────

export const cd: CommandSpec = {
  name: 'cd',
  summary: 'Entra em outra pasta (cd .. volta uma)',
  usage: 'cd [pasta]',
  example: 'cd logs',
  completes: 'dirs',
  run: ({ state, args }) => {
    if (args.length > 1) {
      return {
        lines: [err('cd: too many arguments', 'too_many_arguments', { command: 'cd' })],
        exitCode: 1,
      };
    }
    let typed = args[0] ?? '~';
    let echo = false;
    if (typed === '-') {
      if (!state.previousCwd) {
        return { lines: [err('cd: OLDPWD not set', 'not_found', { path: '-' })], exitCode: 1 };
      }
      typed = state.previousCwd;
      echo = true;
    }
    const absolute = resolve(state, typed);
    const node = getNode(state.vfs, absolute);
    if (!node) {
      return {
        lines: [
          err(
            `cd: ${typed}: No such file or directory`,
            'not_found',
            notFoundParams(state, state.vfs, typed),
          ),
        ],
        exitCode: 1,
      };
    }
    if (node.type !== 'dir') {
      return {
        lines: [err(`cd: ${typed}: Not a directory`, 'not_a_directory', { path: typed })],
        exitCode: 1,
      };
    }
    return {
      lines: echo ? [out(absolute)] : [],
      exitCode: 0,
      state: { cwd: absolute, previousCwd: state.cwd },
      targets: [absolute],
    };
  },
};

// ─── mkdir ─────────────────────────────────────────────────────────────────

export const mkdir: CommandSpec = {
  name: 'mkdir',
  summary: 'Cria uma pasta nova',
  usage: 'mkdir [-p] pasta...',
  example: 'mkdir backups',
  completes: 'dirs',
  run: ({ state, args }) => {
    const { flags, operands, invalid } = parseOptions(args, 'p');
    if (invalid) return invalidOption('mkdir', invalid);
    if (operands.length === 0) {
      return {
        lines: [err('mkdir: missing operand', 'missing_operand', { command: 'mkdir' })],
        exitCode: 1,
      };
    }
    let vfs = state.vfs;
    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    for (const typed of operands) {
      const absolute = resolve(state, typed);
      const result = makeDir(vfs, absolute, { parents: flags.has('p') });
      if (result.ok) {
        vfs = result.vfs;
        targets.push(absolute);
      } else {
        exitCode = 1;
        lines.push(
          err(
            `mkdir: cannot create directory '${typed}': ${FS_ERROR_TEXT[result.code]}`,
            result.code,
            { path: typed },
          ),
        );
      }
    }
    return { lines, exitCode, state: { vfs }, targets };
  },
};

// ─── mv / cp ───────────────────────────────────────────────────────────────

function transferCommand(kind: 'mv' | 'cp'): CommandSpec['run'] {
  return ({ state, args }: CommandContext): CommandResult => {
    const { flags, operands, invalid } = parseOptions(args, kind === 'cp' ? 'r' : '');
    if (invalid) return invalidOption(kind, invalid);
    if (operands.length === 0) {
      return {
        lines: [err(`${kind}: missing file operand`, 'missing_operand', { command: kind })],
        exitCode: 1,
      };
    }
    if (operands.length === 1) {
      const only = operands[0] ?? '';
      return {
        lines: [
          err(`${kind}: missing destination file operand after '${only}'`, 'missing_destination', {
            command: kind,
            path: only,
          }),
        ],
        exitCode: 1,
      };
    }

    const typedTarget = operands[operands.length - 1] ?? '';
    const sources = operands.slice(0, -1);
    const target = resolve(state, typedTarget);
    if (sources.length > 1 && !isDir(state.vfs, target)) {
      return {
        lines: [
          err(`${kind}: target '${typedTarget}' is not a directory`, 'target_not_directory', {
            command: kind,
            path: typedTarget,
          }),
        ],
        exitCode: 1,
      };
    }

    let vfs = state.vfs;
    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    const fail = (line: OutputLine) => {
      lines.push(line);
      exitCode = 1;
    };

    for (const typed of sources) {
      const source = resolve(state, typed);
      const node = getNode(vfs, source);
      if (!node) {
        fail(
          err(
            `${kind}: cannot stat '${typed}': No such file or directory`,
            'not_found',
            notFoundParams(state, vfs, typed),
          ),
        );
        continue;
      }
      if (kind === 'cp' && node.type === 'dir' && !flags.has('r')) {
        fail(
          err(`cp: -r not specified; omitting directory '${typed}'`, 'omitting_directory', {
            path: typed,
          }),
        );
        continue;
      }
      const destination = finalDestination(vfs, source, target);
      const result = kind === 'mv' ? moveNode(vfs, source, target) : copyNode(vfs, source, target);
      if (result.ok) {
        vfs = result.vfs;
        targets.push(source, destination);
        continue;
      }
      const shownDestination =
        destination === target
          ? typedTarget
          : `${typedTarget.replace(/\/$/, '')}/${basename(source)}`;
      switch (result.code) {
        case 'same_file':
          fail(
            err(`${kind}: '${typed}' and '${shownDestination}' are the same file`, 'same_file', {
              path: typed,
            }),
          );
          break;
        case 'move_into_itself':
          fail(
            err(
              `${kind}: cannot ${kind === 'mv' ? 'move' : 'copy'} '${typed}' to a subdirectory of itself, '${shownDestination}'`,
              'move_into_itself',
              { path: typed, target: shownDestination },
            ),
          );
          break;
        case 'overwrite_dir_with_file':
          fail(
            err(
              `${kind}: cannot overwrite non-directory '${shownDestination}' with directory '${typed}'`,
              'overwrite_dir_with_file',
              { path: typed, target: shownDestination },
            ),
          );
          break;
        case 'is_a_directory':
          fail(
            err(
              `${kind}: cannot overwrite directory '${shownDestination}' with non-directory`,
              'is_a_directory',
              { path: shownDestination },
            ),
          );
          break;
        case 'already_exists':
          fail(
            err(
              `${kind}: cannot ${kind === 'mv' ? 'move' : 'copy'} '${typed}' to '${shownDestination}': Directory not empty`,
              'already_exists',
              { path: shownDestination },
            ),
          );
          break;
        default:
          fail(
            err(
              `${kind}: cannot ${kind === 'mv' ? 'move' : 'create regular file'} ${kind === 'mv' ? `'${typed}' to ` : ''}'${shownDestination}': ${FS_ERROR_TEXT[result.code]}`,
              result.code,
              { path: shownDestination },
            ),
          );
      }
    }
    return { lines, exitCode, state: { vfs }, targets };
  };
}

export const mv: CommandSpec = {
  name: 'mv',
  summary: 'Move ou renomeia arquivos e pastas',
  usage: 'mv origem... destino',
  example: 'mv *.log logs/',
  completes: 'paths',
  run: transferCommand('mv'),
};

export const cp: CommandSpec = {
  name: 'cp',
  summary: 'Copia arquivos (cp -r copia pastas)',
  usage: 'cp [-r] origem... destino',
  example: 'cp relatorio.txt backups/',
  completes: 'paths',
  run: transferCommand('cp'),
};

// ─── rm ────────────────────────────────────────────────────────────────────

export const rm: CommandSpec = {
  name: 'rm',
  summary: 'Apaga arquivos (rm -r apaga pastas). Não tem lixeira!',
  usage: 'rm [-r] [-f] caminho...',
  example: 'rm rascunho.txt',
  completes: 'paths',
  run: ({ state, args }) => {
    const { flags, operands, invalid } = parseOptions(args, 'rfR');
    if (invalid) return invalidOption('rm', invalid);
    const recursive = flags.has('r') || flags.has('R');
    const force = flags.has('f');
    if (operands.length === 0) {
      if (force) return { lines: [], exitCode: 0 };
      return {
        lines: [err('rm: missing operand', 'missing_operand', { command: 'rm' })],
        exitCode: 1,
      };
    }
    let vfs = state.vfs;
    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    for (const typed of operands) {
      const absolute = resolve(state, typed);
      const last = typed.replace(/\/+$/, '').split('/').pop();
      if (absolute === '/' || last === '.' || last === '..') {
        lines.push(
          err(
            absolute === '/'
              ? `rm: it is dangerous to operate recursively on '/'`
              : `rm: refusing to remove '.' or '..' directory: skipping '${typed}'`,
            'dangerous_root',
            { path: typed },
          ),
        );
        exitCode = 1;
        continue;
      }
      const node = getNode(vfs, absolute);
      if (!node) {
        if (!force) {
          lines.push(
            err(
              `rm: cannot remove '${typed}': No such file or directory`,
              'not_found',
              notFoundParams(state, vfs, typed),
            ),
          );
          exitCode = 1;
        }
        continue;
      }
      if (node.type === 'dir' && !recursive) {
        lines.push(
          err(`rm: cannot remove '${typed}': Is a directory`, 'is_a_directory', {
            path: typed,
            command: 'rm',
          }),
        );
        exitCode = 1;
        continue;
      }
      const result = removeNode(vfs, absolute);
      if (result.ok) {
        vfs = result.vfs;
        targets.push(absolute);
      }
    }
    // Se apagou a pasta atual (ou uma acima dela), volta para a pasta pessoal.
    const cwdGone = !isDir(vfs, state.cwd);
    return {
      lines,
      exitCode,
      state: cwdGone ? { vfs, cwd: isDir(vfs, state.home) ? state.home : '/' } : { vfs },
      targets,
    };
  },
};

// ─── cat / touch ───────────────────────────────────────────────────────────

export const cat: CommandSpec = {
  name: 'cat',
  summary: 'Mostra o conteúdo de um arquivo',
  usage: 'cat arquivo...',
  example: 'cat relatorio.txt',
  completes: 'paths',
  run: ({ state, args }) => {
    if (args.length === 0) {
      return {
        lines: [err('cat: missing operand', 'missing_operand', { command: 'cat' })],
        exitCode: 1,
      };
    }
    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    for (const typed of args) {
      const absolute = resolve(state, typed);
      const node = getNode(state.vfs, absolute);
      if (!node) {
        lines.push(
          err(
            `cat: ${typed}: No such file or directory`,
            'not_found',
            notFoundParams(state, state.vfs, typed),
          ),
        );
        exitCode = 1;
      } else if (node.type === 'dir') {
        lines.push(
          err(`cat: ${typed}: Is a directory`, 'is_a_directory', { path: typed, command: 'cat' }),
        );
        exitCode = 1;
      } else {
        lines.push(...node.content.split('\n').map(out));
        targets.push(absolute);
      }
    }
    return { lines, exitCode, targets };
  },
};

export const touch: CommandSpec = {
  name: 'touch',
  summary: 'Cria um arquivo vazio',
  usage: 'touch arquivo...',
  example: 'touch notas.txt',
  completes: 'paths',
  run: ({ state, args }) => {
    if (args.length === 0) {
      return {
        lines: [err('touch: missing file operand', 'missing_operand', { command: 'touch' })],
        exitCode: 1,
      };
    }
    let vfs = state.vfs;
    const lines: OutputLine[] = [];
    const targets: string[] = [];
    let exitCode = 0;
    for (const typed of args) {
      const absolute = resolve(state, typed);
      if (getNode(vfs, absolute)) {
        targets.push(absolute);
        continue;
      }
      const result = writeFile(vfs, absolute, '');
      if (result.ok) {
        vfs = result.vfs;
        targets.push(absolute);
      } else {
        lines.push(
          err(`touch: cannot touch '${typed}': ${FS_ERROR_TEXT[result.code]}`, result.code, {
            path: typed,
          }),
        );
        exitCode = 1;
      }
    }
    return { lines, exitCode, state: { vfs }, targets };
  },
};
