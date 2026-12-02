import { describe, expect, it } from 'vitest';
import { expandGlob, matchAbsolute } from './glob';
import { lex } from './lexer';
import { fromTree } from './vfs';

const vfs = fromTree({
  home: {
    ana: {
      'app.log': '',
      'erro.log': '',
      'notas.txt': '',
      '.oculto.log': '',
      backlog: '',
      logs: { 'velho.log': '' },
      docs: { 'a.txt': '', 'b.md': '' },
    },
  },
});

function expand(pattern: string, cwd = '/home/ana'): string[] {
  const result = lex(pattern);
  if (!result.ok) throw new Error();
  const word = result.pipeline.commands[0]?.line.words[0] ?? [];
  return expandGlob(vfs, cwd, '/home/ana', word);
}

describe('expandGlob', () => {
  it('*.log pega só a extensão .log, sem ocultos e mantendo o caminho relativo', () => {
    expect(expand('*.log')).toEqual(['app.log', 'erro.log']);
  });

  it('funciona em subpastas, com ../ e com caminho absoluto', () => {
    expect(expand('logs/*.log')).toEqual(['logs/velho.log']);
    expect(expand('../docs/*.txt', '/home/ana/logs')).toEqual(['../docs/a.txt']);
    expect(expand('/home/ana/docs/*')).toEqual(['/home/ana/docs/a.txt', '/home/ana/docs/b.md']);
  });

  it('? e [ ] e curinga em pasta intermediária', () => {
    expect(expand('docs/?.md')).toEqual(['docs/b.md']);
    expect(expand('docs/[ab].txt')).toEqual(['docs/a.txt']);
    expect(expand('*/a.txt')).toEqual(['docs/a.txt']);
  });

  it('.* mostra ocultos; sem correspondência devolve vazio', () => {
    expect(expand('.*.log')).toEqual(['.oculto.log']);
    expect(expand('*.csv')).toEqual([]);
  });
});

describe('matchAbsolute', () => {
  it('conta só caminhos que existem', () => {
    expect(matchAbsolute(vfs, '/home/ana/*.log')).toHaveLength(2);
    expect(matchAbsolute(vfs, '/home/ana/inexistente')).toEqual([]);
  });
});
