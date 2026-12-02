/** Sugestões didáticas: maiúsculas trocadas, nomes parecidos e comandos do Windows. */
import { segments } from './path';
import { getNode, type Vfs } from './vfs';

/**
 * Se `typed` não existe mas existiria ignorando maiúsculas/minúsculas,
 * devolve o caminho corrigido no MESMO formato em que foi digitado.
 */
export function caseInsensitiveMatch(
  vfs: Vfs,
  cwd: string,
  home: string,
  typed: string,
): string | null {
  let dir: string;
  let rest = typed;
  let prefix = '';
  if (typed.startsWith('/')) {
    dir = '/';
    prefix = '/';
  } else if (typed === '~' || typed.startsWith('~/')) {
    dir = home;
    prefix = '~/';
    rest = typed.slice(2);
  } else {
    dir = cwd;
  }

  const corrected: string[] = [];
  let changed = false;
  let current = getNode(vfs, dir);
  let currentPath = dir;
  for (const segment of segments(rest)) {
    if (current?.type !== 'dir') return null;
    if (segment === '.' || segment === '..') {
      corrected.push(segment);
      currentPath =
        segment === '..' ? '/' + segments(currentPath).slice(0, -1).join('/') : currentPath;
      current = getNode(vfs, currentPath);
      continue;
    }
    let name = segment;
    if (!(segment in current.children)) {
      const matches = Object.keys(current.children).filter(
        (n) => n.toLowerCase() === segment.toLowerCase(),
      );
      if (matches.length !== 1 || !matches[0]) return null;
      name = matches[0];
      changed = true;
    }
    corrected.push(name);
    currentPath = currentPath === '/' ? `/${name}` : `${currentPath}/${name}`;
    current = getNode(vfs, currentPath);
  }
  if (!changed) return null;
  return prefix + corrected.join('/') + (typed.endsWith('/') && corrected.length ? '/' : '');
}

export function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j] ?? 0;
      row[j] = Math.min(
        (row[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = temp;
    }
  }
  return row[b.length] ?? 0;
}

/** Nome mais parecido (distância ≤ 2), ou null. */
export function closestName(name: string, candidates: readonly string[]): string | null {
  let best: string | null = null;
  let bestDistance = 3;
  for (const candidate of candidates) {
    const distance = levenshtein(name.toLowerCase(), candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** Comandos do Windows (cmd) que iniciantes costumam digitar. */
export const WINDOWS_EQUIVALENTS: Readonly<Record<string, string>> = {
  dir: 'ls',
  cls: 'clear',
  copy: 'cp',
  move: 'mv',
  del: 'rm',
  erase: 'rm',
  type: 'cat',
  md: 'mkdir',
  rd: 'rm -r',
  rmdir: 'rm -r',
  ren: 'mv',
  ipconfig: 'ip addr show',
};
