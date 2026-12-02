import { describe, expect, it } from 'vitest';
import { createShell, execute } from './shell';
import type { OutputLine, ShellState } from './types';
import { getNode, listDir } from './vfs';

const HOME = '/home/estagiario';

function shell(): ShellState {
  return createShell({
    user: 'estagiario',
    cwd: HOME,
    fs: {
      home: {
        estagiario: {
          'app.log': 'INFO ok',
          'erro.log': 'ERROR',
          'notas.txt': 'linha 1\nlinha 2',
          Logs: {},
          docs: { 'manual.txt': 'leia' },
        },
      },
    },
  });
}

/** Executa várias linhas em sequência e devolve o estado final e a saída da última. */
function run(...inputs: string[]): { state: ShellState; lines: OutputLine[]; clear: boolean } {
  let state = shell();
  let last = { lines: [] as OutputLine[], clear: false };
  for (const input of inputs) {
    const result = execute(state, input);
    state = result.state;
    last = result;
  }
  return { state, ...last };
}

const text = (lines: OutputLine[]) => lines.map((l) => l.text);
const firstError = (lines: OutputLine[]) => lines.find((l) => l.stream === 'stderr')?.error;

describe('fluxo das missões', () => {
  it('organizar logs: mkdir + mv com curinga + ls', () => {
    const { state, lines } = run('mkdir logs', 'mv *.log logs/', 'ls logs');
    expect(text(lines)).toEqual(['app.log  erro.log']);
    expect(listDir(state.vfs, HOME)).toEqual(['Logs', 'docs', 'logs', 'notas.txt']);
  });

  it('cd, pwd, cd .. e cd sem argumento', () => {
    expect(text(run('cd docs', 'pwd').lines)).toEqual([`${HOME}/docs`]);
    expect(run('cd docs', 'cd ..').state.cwd).toBe(HOME);
    expect(run('cd /', 'cd').state.cwd).toBe(HOME);
    expect(run('cd docs', 'cd -').state.cwd).toBe(HOME);
  });

  it('&& para no primeiro erro; ; continua', () => {
    expect(getNode(run('cd nada && mkdir x').state.vfs, `${HOME}/x`)).toBeNull();
    expect(getNode(run('cd nada ; mkdir x').state.vfs, `${HOME}/x`)).not.toBeNull();
  });
});

describe('ls', () => {
  it('marca pastas e arquivos para colorir; ignora ocultos sem -a', () => {
    const { lines } = run('touch .oculto', 'ls');
    expect(lines[0]?.spans?.filter((s) => s.style === 'dir').map((s) => s.text)).toEqual([
      'Logs',
      'docs',
    ]);
    expect(lines[0]?.text).not.toContain('.oculto');
    expect(run('touch .oculto', 'ls -a').lines[0]?.text).toContain('.oculto');
  });

  it('-l mostra tipo e tamanho; pasta vazia avisa', () => {
    expect(run('ls -l docs').lines[0]?.text).toMatch(/^-rw-r--r-- estagiario +4 manual\.txt$/);
    expect(text(run('ls Logs').lines)).toEqual(['(vazia)']);
  });

  it('erro com sugestão de maiúsculas', () => {
    const error = firstError(run('ls DOCS').lines);
    expect(error).toEqual({
      code: 'not_found',
      params: { path: 'DOCS', caseMatch: 'docs' },
      command: 'ls',
    });
  });

  it('opção inválida', () => {
    expect(firstError(run('ls -z').lines)).toMatchObject({
      code: 'invalid_option',
      params: { option: 'z' },
    });
  });
});

describe('mensagens de erro no estilo bash, com código para a explicação', () => {
  it.each([
    ['cd nada', 'cd: nada: No such file or directory', 'not_found'],
    ['cd notas.txt', 'cd: notas.txt: Not a directory', 'not_a_directory'],
    ['mkdir docs', "mkdir: cannot create directory 'docs': File exists", 'already_exists'],
    ['mkdir', 'mkdir: missing operand', 'missing_operand'],
    ['mv app.log', "mv: missing destination file operand after 'app.log'", 'missing_destination'],
    ['mv *.csv docs', "mv: cannot stat '*.csv': No such file or directory", 'not_found'],
    [
      'mv app.log erro.log notas.txt',
      "mv: target 'notas.txt' is not a directory",
      'target_not_directory',
    ],
    [
      'mv docs docs/sub',
      "mv: cannot move 'docs' to a subdirectory of itself, 'docs/sub'",
      'move_into_itself',
    ],
    ['cp docs copia', "cp: -r not specified; omitting directory 'docs'", 'omitting_directory'],
    ['rm docs', "rm: cannot remove 'docs': Is a directory", 'is_a_directory'],
    ['rm -r /', "rm: it is dangerous to operate recursively on '/'", 'dangerous_root'],
    ['cat docs', 'cat: docs: Is a directory', 'is_a_directory'],
    ['touch x/y.txt', "touch: cannot touch 'x/y.txt': No such file or directory", 'not_found'],
    ['ls | wc', "bash: '|' não é suportado neste terminal", 'unsupported_syntax'],
    ["echo 'oi", "bash: unexpected EOF while looking for matching `''", 'unclosed_quote'],
  ])('%s', (input, message, code) => {
    const { lines } = run(input);
    expect(lines[0]?.text).toBe(message);
    expect(lines[0]?.error?.code).toBe(code);
  });
});

describe('comando inexistente', () => {
  it('sugere comando parecido', () => {
    expect(firstError(run('mkdri logs').lines)).toEqual({
      code: 'command_not_found',
      params: { command: 'mkdri', suggestion: 'mkdir' },
    });
  });

  it('reconhece comandos do Windows', () => {
    expect(firstError(run('dir').lines)?.params).toEqual({ command: 'dir', windows: 'ls' });
    expect(firstError(run('ipconfig').lines)?.params.windows).toBe('ip addr show');
  });
});

describe('outros comandos', () => {
  it('cat, echo, cp -r, rm -rf e clear', () => {
    expect(text(run('cat notas.txt').lines)).toEqual(['linha 1', 'linha 2']);
    expect(text(run('echo "Olá  mundo" !').lines)).toEqual(['Olá  mundo !']);
    expect(getNode(run('cp -r docs copia').state.vfs, `${HOME}/copia/manual.txt`)).not.toBeNull();
    expect(getNode(run('rm -rf docs').state.vfs, `${HOME}/docs`)).toBeNull();
    expect(run('rm -f nada').lines).toEqual([]);
    expect(run('ls', 'clear').clear).toBe(true);
  });

  it('apagar a pasta atual leva de volta à pasta pessoal', () => {
    expect(run('cd docs', 'rm -r ../docs').state.cwd).toBe(HOME);
  });

  it('ajuda lista comandos; ajuda <cmd> mostra exemplo; help é sinônimo', () => {
    expect(text(run('ajuda').lines).join('\n')).toContain('mkdir');
    expect(text(run('ajuda mv').lines)).toContain('  Exemplo: mv *.log logs/');
    expect(text(run('help mv').lines)).toEqual(text(run('ajuda mv').lines));
  });

  it('~ expande para a pasta pessoal; entre aspas não', () => {
    expect(run('cd /', 'cd ~/docs').state.cwd).toBe(`${HOME}/docs`);
    expect(text(run("echo '~'").lines)).toEqual(['~']);
  });
});

describe('histórico interpretado (para os validadores)', () => {
  it('guarda comando, argumentos expandidos, alvos absolutos e o estado depois', () => {
    const { state } = run('mkdir logs', 'mv *.log logs', 'cd logs && ls');
    const [mkdir, mv, cd, ls] = state.history;
    expect(mkdir).toMatchObject({ command: 'mkdir', targets: [`${HOME}/logs`], exitCode: 0 });
    expect(mv?.args).toEqual(['app.log', 'erro.log', 'logs']);
    expect(cd?.cwdAfter).toBe(`${HOME}/logs`);
    expect(ls).toMatchObject({ command: 'ls', targets: [`${HOME}/logs`], input: 'cd logs && ls' });
    expect(getNode(ls?.vfsAfter ?? shell().vfs, `${HOME}/logs/app.log`)).not.toBeNull();
  });

  it('registra comandos que falharam e o alias com o nome canônico', () => {
    const { state } = run('cd nada', 'help');
    expect(state.history.map((h) => [h.command, h.exitCode])).toEqual([
      ['cd', 1],
      ['ajuda', 0],
    ]);
  });
});
