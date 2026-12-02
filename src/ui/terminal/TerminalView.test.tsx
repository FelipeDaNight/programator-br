// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createShell, createTerminalSession } from '@sim/terminal';
import { afterEach, describe, expect, it } from 'vitest';
import { TerminalView } from './TerminalView';

afterEach(cleanup);

function setup() {
  const session = createTerminalSession(
    createShell({
      user: 'ana',
      home: '/home/ana',
      cwd: '/home/ana',
      fs: { home: { ana: { documentos: {}, downloads: {}, 'notas.txt': '' } } },
    }),
  );
  render(<TerminalView session={session} explain={(e) => [`explicação de ${e.code}`]} />);
  const input = screen.getByLabelText<HTMLInputElement>('Linha de comando');
  const log = screen.getByRole('log');
  const type = (text: string) => {
    fireEvent.change(input, { target: { value: text } });
  };
  const key = (k: string, init: Partial<KeyboardEventInit> = {}) => {
    fireEvent.keyDown(input, { key: k, ...init });
  };
  const enter = (text: string) => {
    type(text);
    key('Enter');
  };
  return { input, log, type, key, enter };
}

describe('TerminalView', () => {
  it('executa o comando, ecoa o prompt e atualiza o prompt depois do cd', () => {
    const { log, enter } = setup();
    expect(log.textContent).toContain('Digite ajuda para ver os comandos');
    enter('cd documentos');
    expect(log.textContent).toContain('ana@pc-ti:~$ cd documentos');
    expect(log.textContent).toContain('ana@pc-ti:~/documentos$');
  });

  it('mostra o erro e a explicação logo abaixo', () => {
    const { log, enter } = setup();
    enter('cd nada');
    expect(log.textContent).toContain('cd: nada: No such file or directory');
    expect(log.textContent).toContain('↳ explicação de not_found');
  });

  it('↑ e ↓ navegam no histórico, voltando ao rascunho', () => {
    const { input, key, enter, type } = setup();
    enter('ls');
    enter('pwd');
    type('rascunho');
    key('ArrowUp');
    expect(input.value).toBe('pwd');
    key('ArrowUp');
    expect(input.value).toBe('ls');
    key('ArrowDown');
    key('ArrowDown');
    expect(input.value).toBe('rascunho');
  });

  it('Tab completa; com várias opções, lista as candidatas', () => {
    const { input, log, key, type } = setup();
    type('cd doc');
    key('Tab');
    expect(input.value).toBe('cd documentos/');
    type('cd d');
    key('Tab');
    expect(log.textContent).toMatch(/documentos\/? {2}downloads\/?/);
    expect(input.value).toBe('cd do');
  });

  it('Ctrl+C cancela a linha e Ctrl+L limpa a tela', () => {
    const { input, log, type, key, enter } = setup();
    enter('ls');
    type('mkdir x');
    key('c', { ctrlKey: true, code: 'KeyC' });
    expect(input.value).toBe('');
    expect(log.textContent).toContain('mkdir x^C');
    key('l', { ctrlKey: true, code: 'KeyL' });
    expect(log.textContent).not.toContain('mkdir x^C');
  });

  it('clear limpa a tela', () => {
    const { log, enter } = setup();
    enter('ls');
    enter('clear');
    expect(log.textContent).not.toContain('notas.txt');
  });
});
