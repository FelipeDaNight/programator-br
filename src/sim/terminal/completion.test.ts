import { describe, expect, it } from 'vitest';
import { defaultRegistry } from './commands';
import { complete } from './completion';
import { createShell } from './shell';

const state = createShell({
  user: 'ana',
  cwd: '/home/ana',
  fs: {
    home: {
      ana: {
        'relatorio-jan.csv': '',
        'relatorio-fev.csv': '',
        'minha pasta': {},
        logs: { 'app.log': '' },
        'leia-me.txt': '',
      },
    },
  },
});

const tab = (input: string, cursor = input.length) =>
  complete(state, defaultRegistry, input, cursor);

describe('complete', () => {
  it('completa nome de comando', () => {
    expect(tab('mkd')).toMatchObject({ input: 'mkdir ', candidates: [] });
    expect(tab('c').candidates).toEqual(['cat', 'cd', 'clear', 'cp']);
  });

  it('completa caminho; pasta ganha "/" e arquivo ganha espaço', () => {
    expect(tab('cd lo').input).toBe('cd logs/');
    expect(tab('cat le').input).toBe('cat leia-me.txt ');
    expect(tab('ls logs/a').input).toBe('ls logs/app.log ');
  });

  it('várias opções: estende até o prefixo comum e lista as opções', () => {
    expect(tab('mv rel')).toMatchObject({
      input: 'mv relatorio-',
      candidates: ['relatorio-fev.csv', 'relatorio-jan.csv'],
    });
  });

  it('cd completa só pastas; nomes com espaço são escapados', () => {
    expect(tab('cd mi').input).toBe('cd minha\\ pasta/');
    expect(tab('cd le').input).toBe('cd le');
  });

  it('completa no meio da linha e depois de && ', () => {
    expect(tab('ls lo && pwd', 5)).toMatchObject({ input: 'ls logs/ && pwd', cursor: 8 });
    expect(tab('cd logs && pw').input).toBe('cd logs && pwd ');
  });

  it('ajuda completa nomes de comando', () => {
    expect(tab('ajuda mk').input).toBe('ajuda mkdir ');
  });
});
