/**
 * Sistema de arquivos virtual IMUTÁVEL.
 *
 * Toda operação devolve um novo VFS (compartilhando os nós não alterados),
 * então guardar o estado depois de cada comando é barato: é isso que permite
 * voltar passos na demonstração e avaliar validadores no histórico.
 */
import { basename, dirname, isInside, join, segments } from './path';

export interface FileNode {
  readonly type: 'file';
  readonly content: string;
}

export interface DirNode {
  readonly type: 'dir';
  readonly children: Readonly<Record<string, FsNode>>;
}

export type FsNode = FileNode | DirNode;

/** O VFS é a própria raiz. */
export type Vfs = DirNode;

/** Formato compacto usado no conteúdo: texto = arquivo, objeto = pasta. */
export interface FsTreeInput {
  [name: string]: string | FsTreeInput;
}

export type FsErrorCode =
  | 'not_found'
  | 'already_exists'
  | 'not_a_directory'
  | 'is_a_directory'
  | 'move_into_itself'
  | 'same_file'
  | 'overwrite_dir_with_file';

export type FsResult = { ok: true; vfs: Vfs } | { ok: false; code: FsErrorCode; path: string };

export const emptyVfs = (): Vfs => ({ type: 'dir', children: {} });

export function fromTree(tree: FsTreeInput): Vfs {
  const children: Record<string, FsNode> = {};
  for (const [name, value] of Object.entries(tree)) {
    children[name] = typeof value === 'string' ? { type: 'file', content: value } : fromTree(value);
  }
  return { type: 'dir', children };
}

export function toTree(dir: DirNode): FsTreeInput {
  const tree: FsTreeInput = {};
  for (const [name, node] of Object.entries(dir.children)) {
    tree[name] = node.type === 'file' ? node.content : toTree(node);
  }
  return tree;
}

export function getNode(vfs: Vfs, absolute: string): FsNode | null {
  let node: FsNode = vfs;
  for (const segment of segments(absolute)) {
    if (node.type !== 'dir') return null;
    const child: FsNode | undefined = node.children[segment];
    if (!child) return null;
    node = child;
  }
  return node;
}

export const isDir = (vfs: Vfs, absolute: string) => getNode(vfs, absolute)?.type === 'dir';
export const exists = (vfs: Vfs, absolute: string) => getNode(vfs, absolute) !== null;

/** Nomes dentro de uma pasta, em ordem alfabética (ordem "C", como `LC_ALL=C ls`). */
export function listDir(vfs: Vfs, absolute: string): string[] | null {
  const node = getNode(vfs, absolute);
  if (node?.type !== 'dir') return null;
  return Object.keys(node.children).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Substitui (ou remove, com `null`) o nó em `absolute`, recriando só o caminho até ele. */
function replaceAt(dir: DirNode, parts: readonly string[], node: FsNode | null): DirNode {
  const [head, ...rest] = parts;
  if (head === undefined) throw new Error('replaceAt: caminho vazio');
  let children: Record<string, FsNode> = { ...dir.children };
  if (rest.length === 0) {
    if (node) children[head] = node;
    else children = Object.fromEntries(Object.entries(children).filter(([name]) => name !== head));
  } else {
    const child = children[head];
    if (child?.type !== 'dir') throw new Error(`replaceAt: ${head} não é pasta`);
    children[head] = replaceAt(child, rest, node);
  }
  return { type: 'dir', children };
}

/** Confere que o pai existe e é pasta. */
function checkParent(vfs: Vfs, absolute: string): FsResult | null {
  const parent = getNode(vfs, dirname(absolute));
  if (!parent) return { ok: false, code: 'not_found', path: absolute };
  if (parent.type !== 'dir') return { ok: false, code: 'not_a_directory', path: absolute };
  return null;
}

export function makeDir(vfs: Vfs, absolute: string, options: { parents?: boolean } = {}): FsResult {
  const existing = getNode(vfs, absolute);
  if (existing) {
    if (options.parents && existing.type === 'dir') return { ok: true, vfs };
    return { ok: false, code: 'already_exists', path: absolute };
  }
  if (options.parents) {
    let current = vfs;
    const parts = segments(absolute);
    for (let i = 1; i <= parts.length; i++) {
      const partial = '/' + parts.slice(0, i).join('/');
      const node = getNode(current, partial);
      if (node?.type === 'file') return { ok: false, code: 'not_a_directory', path: partial };
      if (!node) current = replaceAt(current, parts.slice(0, i), { type: 'dir', children: {} });
    }
    return { ok: true, vfs: current };
  }
  const parentError = checkParent(vfs, absolute);
  if (parentError) return parentError;
  return { ok: true, vfs: replaceAt(vfs, segments(absolute), { type: 'dir', children: {} }) };
}

export function writeFile(vfs: Vfs, absolute: string, content: string): FsResult {
  const existing = getNode(vfs, absolute);
  if (existing?.type === 'dir') return { ok: false, code: 'is_a_directory', path: absolute };
  const parentError = checkParent(vfs, absolute);
  if (parentError) return parentError;
  return { ok: true, vfs: replaceAt(vfs, segments(absolute), { type: 'file', content }) };
}

export function removeNode(vfs: Vfs, absolute: string): FsResult {
  if (absolute === '/') return { ok: false, code: 'is_a_directory', path: absolute };
  if (!getNode(vfs, absolute)) return { ok: false, code: 'not_found', path: absolute };
  return { ok: true, vfs: replaceAt(vfs, segments(absolute), null) };
}

/**
 * Destino final de um mv/cp: se `target` é uma pasta existente, o item vai
 * para dentro dela com o mesmo nome.
 */
export function finalDestination(vfs: Vfs, source: string, target: string): string {
  return isDir(vfs, target) ? join(target, basename(source)) : target;
}

function transfer(vfs: Vfs, source: string, target: string, keepSource: boolean): FsResult {
  const node = getNode(vfs, source);
  if (!node) return { ok: false, code: 'not_found', path: source };

  const destination = finalDestination(vfs, source, target);
  if (destination === source) return { ok: false, code: 'same_file', path: source };
  if (node.type === 'dir' && isInside(destination, source)) {
    return { ok: false, code: 'move_into_itself', path: destination };
  }

  const existing = getNode(vfs, destination);
  if (existing) {
    if (existing.type === 'dir' && node.type === 'file') {
      return { ok: false, code: 'is_a_directory', path: destination };
    }
    if (existing.type === 'file' && node.type === 'dir') {
      return { ok: false, code: 'overwrite_dir_with_file', path: destination };
    }
    if (existing.type === 'dir') {
      // mv de pasta sobre pasta existente: só se a de destino estiver vazia.
      if (Object.keys(existing.children).length > 0) {
        return { ok: false, code: 'already_exists', path: destination };
      }
    }
  }
  const parentError = checkParent(vfs, destination);
  if (parentError) return parentError;

  const base = keepSource ? vfs : replaceAt(vfs, segments(source), null);
  return { ok: true, vfs: replaceAt(base, segments(destination), node) };
}

export const moveNode = (vfs: Vfs, source: string, target: string) =>
  transfer(vfs, source, target, false);
export const copyNode = (vfs: Vfs, source: string, target: string) =>
  transfer(vfs, source, target, true);

/** Todos os caminhos absolutos (pastas e arquivos), em profundidade. */
export function walk(vfs: Vfs, start = '/'): { path: string; node: FsNode }[] {
  const out: { path: string; node: FsNode }[] = [];
  const visit = (path: string, node: FsNode) => {
    out.push({ path, node });
    if (node.type === 'dir') {
      for (const name of Object.keys(node.children).sort()) {
        const child = node.children[name];
        if (child) visit(join(path, name), child);
      }
    }
  };
  const root = getNode(vfs, start);
  if (root) visit(start, root);
  return out;
}
