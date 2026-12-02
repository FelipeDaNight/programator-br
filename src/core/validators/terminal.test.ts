import type { GuidedStep } from '@core/content/schemas';
import { createShell, execute, type ShellState } from '@sim/terminal';
import { describe, expect, it } from 'vitest';
import { checkGuidedStep, checkValidators } from './shell';
import type { TerminalValidator } from './terminal';

const HOME = '/home/estagiario';

function run(...inputs: string[]): ShellState {
  let state = createShell({
    user: 'estagiario',
    home: HOME,
    cwd: HOME,
    fs: { home: { estagiario: { 'a.log': '', 'b.log': '', 'notas.txt': '', docs: {} } } },
  });
  for (const input of inputs) state = execute(state, input).state;
  return state;
}

const logsDir: TerminalValidator = { type: 'fs_exists', path: `${HOME}/logs`, nodeType: 'dir' };
const twoLogs: TerminalValidator = {
  type: 'fs_glob_count',
  pattern: `${HOME}/logs/*.log`,
  equals: 2,
};
const listed: TerminalValidator = {
  type: 'command_ran',
  command: 'ls',
  target: `${HOME}/logs`,
  afterOthers: true,
};

const check = (v: TerminalValidator, state: ShellState) => checkValidators([v], state)[0];

describe('fs_exists', () => {
  it('passa com o tipo certo', () => {
    expect(check(logsDir, run('mkdir logs'))?.passed).toBe(true);
  });

  it('quase acertou: maiúsculas', () => {
    expect(check(logsDir, run('mkdir Logs'))?.message).toBe(
      'Encontrei “Logs”, mas o nome pedido é “logs”. O Linux diferencia maiúsculas de minúsculas.',
    );
  });

  it('quase acertou: lugar errado', () => {
    expect(check(logsDir, run('mkdir docs/logs'))?.message).toBe(
      'A pasta “logs” está em ~/docs, mas deveria estar em ~.',
    );
  });

  it('quase acertou: tipo errado', () => {
    expect(check(logsDir, run('touch logs'))?.message).toBe(
      '“logs” existe, mas é um arquivo; o pedido era uma pasta.',
    );
  });

  it('não existe: mensagem padrão ou a do conteúdo', () => {
    expect(check(logsDir, run())?.message).toBe('Ainda não existe a pasta “logs” em ~.');
    expect(check({ ...logsDir, message: 'Crie {path}.' }, run())?.message).toBe('Crie ~/logs.');
  });
});

describe('fs_not_exists e fs_glob_count', () => {
  it('fs_not_exists', () => {
    const gone: TerminalValidator = { type: 'fs_not_exists', path: `${HOME}/notas.txt` };
    expect(check(gone, run())?.message).toBe('“notas.txt” ainda existe em ~.');
    expect(check(gone, run('rm notas.txt'))?.passed).toBe(true);
  });

  it('fs_glob_count interpola {got} e {expected}', () => {
    expect(check(twoLogs, run('mkdir logs', 'mv a.log logs'))?.message).toBe(
      'Encontrei 1 itens em ~/logs/*.log; o esperado era 2.',
    );
    expect(check({ ...twoLogs, message: '{got} de {expected}' }, run('mkdir logs'))?.message).toBe(
      '0 de 2',
    );
    expect(check(twoLogs, run('mkdir logs', 'mv *.log logs'))?.passed).toBe(true);
  });
});

describe('command_ran', () => {
  it('conta só comandos que deram certo, no alvo certo', () => {
    const plain: TerminalValidator = { type: 'command_ran', command: 'ls', target: `${HOME}/logs` };
    expect(check(plain, run('ls logs'))?.passed).toBe(false);
    expect(check(plain, run('ls'))?.message).toBe('Falta rodar `ls ~/logs` para conferir.');
    expect(check(plain, run('mkdir logs', 'cd logs', 'ls'))?.passed).toBe(true);
  });

  it('afterOthers: o ls precisa vir depois do resto estar certo', () => {
    const all = [logsDir, twoLogs, listed];
    const early = checkValidators(all, run('mkdir logs', 'ls logs', 'mv *.log logs'));
    expect(early.map((r) => r.passed)).toEqual([true, true, false]);
    expect(early[2]?.message).toContain('antes de terminar o resto');

    const late = checkValidators(all, run('mkdir logs', 'mv *.log logs', 'ls logs'));
    expect(late.every((r) => r.passed)).toBe(true);
  });
});

describe('passo de missão guiada', () => {
  const steps: GuidedStep[] = [
    { id: 'pasta', instruction: '', hint: '', commonMistakes: [], validator: logsDir },
    {
      id: 'mover',
      instruction: '',
      hint: '',
      validator: twoLogs,
      commonMistakes: [
        {
          detector: { type: 'fs_exists', path: `${HOME}/logs/notas.txt`, nodeType: 'file' },
          message: 'notas.txt não é log.',
        },
      ],
    },
    { id: 'listar', instruction: '', hint: '', commonMistakes: [], validator: listed },
  ];

  it('erro comum substitui o feedback genérico', () => {
    const state = run('mkdir logs', 'mv * logs');
    expect(checkGuidedStep(steps, 1, state).message).toBe('notas.txt não é log.');
  });

  it('afterOthers usa os passos anteriores', () => {
    expect(checkGuidedStep(steps, 2, run('mkdir logs', 'ls logs')).passed).toBe(false);
    expect(checkGuidedStep(steps, 2, run('mkdir logs', 'mv *.log logs', 'ls logs')).passed).toBe(
      true,
    );
  });
});
