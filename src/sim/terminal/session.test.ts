import { describe, expect, it, vi } from 'vitest';
import { createTerminalSession } from './session';
import { createShell } from './shell';

const session = () =>
  createTerminalSession(
    createShell({ user: 'ana', cwd: '/home/ana', fs: { home: { ana: { docs: {} } } } }),
  );

describe('TerminalSession', () => {
  it('prompt mostra usuário, máquina e pasta com ~', () => {
    const s = session();
    expect(s.prompt()).toBe('ana@pc-ti:~$');
    s.execute('cd docs');
    expect(s.prompt()).toBe('ana@pc-ti:~/docs$');
  });

  it('guarda as linhas digitadas sem repetir a anterior nem vazias', () => {
    const s = session();
    for (const input of ['ls', 'ls', '', 'pwd', 'ls']) s.execute(input);
    expect(s.inputHistory()).toEqual(['ls', 'pwd', 'ls']);
  });

  it('avisa os interessados a cada execução', () => {
    const s = session();
    const listener = vi.fn();
    const unsubscribe = s.subscribe(listener);
    s.execute('mkdir x');
    unsubscribe();
    s.execute('mkdir y');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(s.getState().history).toHaveLength(2);
  });
});
