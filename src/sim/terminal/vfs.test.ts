import { describe, expect, it } from 'vitest';
import {
  copyNode,
  fromTree,
  getNode,
  listDir,
  makeDir,
  moveNode,
  removeNode,
  toTree,
  walk,
  writeFile,
  type FsResult,
  type Vfs,
} from './vfs';

const base = () => fromTree({ home: { ana: { 'a.log': 'A', docs: { 'b.txt': 'B' } } } });

function ok(result: FsResult): Vfs {
  if (!result.ok) throw new Error(`esperava sucesso, veio ${result.code} em ${result.path}`);
  return result.vfs;
}

describe('vfs imutável', () => {
  it('converte de e para a árvore do conteúdo', () => {
    const tree = { home: { ana: { 'a.log': 'A', docs: {} } } };
    expect(toTree(fromTree(tree))).toEqual(tree);
  });

  it('nunca altera o VFS original e compartilha nós não tocados', () => {
    const before = base();
    const after = ok(makeDir(before, '/home/ana/logs'));
    expect(getNode(before, '/home/ana/logs')).toBeNull();
    expect(getNode(after, '/home/ana/logs')?.type).toBe('dir');
    expect(getNode(after, '/home/ana/docs')).toBe(getNode(before, '/home/ana/docs'));
  });

  it('lista em ordem alfabética "C" (maiúsculas antes)', () => {
    const vfs = fromTree({ d: { b: '', B: '', a: '' } });
    expect(listDir(vfs, '/d')).toEqual(['B', 'a', 'b']);
    expect(listDir(vfs, '/nada')).toBeNull();
  });
});

describe('makeDir', () => {
  it('falha se já existe ou se o pai não existe', () => {
    expect(makeDir(base(), '/home/ana/docs')).toMatchObject({ ok: false, code: 'already_exists' });
    expect(makeDir(base(), '/x/y')).toMatchObject({ ok: false, code: 'not_found' });
    expect(makeDir(base(), '/home/ana/a.log/x')).toMatchObject({
      ok: false,
      code: 'not_a_directory',
    });
  });

  it('-p cria os pais e aceita pasta existente', () => {
    const vfs = ok(makeDir(base(), '/x/y/z', { parents: true }));
    expect(getNode(vfs, '/x/y/z')?.type).toBe('dir');
    expect(makeDir(vfs, '/x/y', { parents: true }).ok).toBe(true);
  });
});

describe('moveNode / copyNode', () => {
  it('move para dentro de uma pasta existente', () => {
    const vfs = ok(moveNode(base(), '/home/ana/a.log', '/home/ana/docs'));
    expect(getNode(vfs, '/home/ana/docs/a.log')).toEqual({ type: 'file', content: 'A' });
    expect(getNode(vfs, '/home/ana/a.log')).toBeNull();
  });

  it('renomeia quando o destino não existe', () => {
    const vfs = ok(moveNode(base(), '/home/ana/a.log', '/home/ana/novo.log'));
    expect(listDir(vfs, '/home/ana')).toEqual(['docs', 'novo.log']);
  });

  it('copia mantendo a origem', () => {
    const vfs = ok(copyNode(base(), '/home/ana/docs', '/home/ana/copia'));
    expect(getNode(vfs, '/home/ana/copia/b.txt')).toEqual({ type: 'file', content: 'B' });
    expect(getNode(vfs, '/home/ana/docs/b.txt')).not.toBeNull();
  });

  it('erros: origem ausente, pasta para dentro de si, mesmo arquivo, pai ausente', () => {
    expect(moveNode(base(), '/nada', '/home')).toMatchObject({ code: 'not_found' });
    expect(moveNode(base(), '/home/ana', '/home/ana/docs')).toMatchObject({
      code: 'move_into_itself',
    });
    expect(moveNode(base(), '/home/ana/a.log', '/home/ana')).toMatchObject({ code: 'same_file' });
    expect(moveNode(base(), '/home/ana/a.log', '/x/y.log')).toMatchObject({ code: 'not_found' });
    expect(moveNode(base(), '/home/ana/docs', '/home/ana/a.log')).toMatchObject({
      code: 'overwrite_dir_with_file',
    });
  });
});

describe('writeFile / removeNode / walk', () => {
  it('escreve, apaga e percorre', () => {
    let vfs = ok(writeFile(base(), '/home/ana/n.txt', 'oi'));
    expect(writeFile(vfs, '/home/ana/docs', 'x')).toMatchObject({ code: 'is_a_directory' });
    vfs = ok(removeNode(vfs, '/home/ana/docs'));
    expect(walk(vfs).map((e) => e.path)).toEqual([
      '/',
      '/home',
      '/home/ana',
      '/home/ana/a.log',
      '/home/ana/n.txt',
    ]);
    expect(removeNode(vfs, '/nada')).toMatchObject({ code: 'not_found' });
  });
});
