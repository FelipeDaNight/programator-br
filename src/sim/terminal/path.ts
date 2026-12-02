/** Manipulação de caminhos POSIX (sempre com "/"). */

/** Divide em segmentos, ignorando barras repetidas: "/a//b/" → ["a", "b"]. */
export function segments(path: string): string[] {
  return path.split('/').filter((s) => s.length > 0);
}

/** Resolve `.` e `..` de um caminho absoluto. `..` na raiz continua na raiz. */
export function normalize(absolute: string): string {
  const out: string[] = [];
  for (const segment of segments(absolute)) {
    if (segment === '.') continue;
    if (segment === '..') out.pop();
    else out.push(segment);
  }
  return '/' + out.join('/');
}

/** Caminho absoluto a partir do diretório atual; `~` vira a pasta pessoal. */
export function resolvePath(cwd: string, path: string, home: string): string {
  if (path === '~' || path.startsWith('~/')) return normalize(home + path.slice(1));
  if (path.startsWith('/')) return normalize(path);
  return normalize(`${cwd}/${path}`);
}

export function dirname(absolute: string): string {
  const parts = segments(absolute);
  parts.pop();
  return '/' + parts.join('/');
}

export function basename(absolute: string): string {
  return segments(absolute).at(-1) ?? '/';
}

export function join(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

/** `/home/ana/docs` com home `/home/ana` → `~/docs` (usado no prompt). */
export function withTilde(absolute: string, home: string): string {
  if (absolute === home) return '~';
  if (absolute.startsWith(home + '/')) return '~' + absolute.slice(home.length);
  return absolute;
}

/** `child` está dentro de `parent` (ou é o próprio)? */
export function isInside(child: string, parent: string): boolean {
  return child === parent || parent === '/' || child.startsWith(parent + '/');
}
