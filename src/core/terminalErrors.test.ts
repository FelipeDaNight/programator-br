import { createShell, execute, type TerminalError } from '@sim/terminal';
import { describe, expect, it } from 'vitest';
import { getBundledContent } from './content/bundledContent';
import { explainTerminalError } from './terminalErrors';

const content = getBundledContent();
if (!content.ok) throw new Error('conteúdo inválido');
const explanations = content.content.errorExplanations;

/** Explicação do primeiro erro que a linha de comando produz. */
function explain(input: string): string[] {
  const state = createShell({
    user: 'estagiario',
    home: '/home/estagiario',
    cwd: '/home/estagiario',
    fs: { home: { estagiario: { docs: {}, 'notas.txt': '' } } },
  });
  const error = execute(state, input).lines.find((l) => l.error)?.error;
  if (!error) throw new Error(`"${input}" não gerou erro`);
  return explainTerminalError(error, explanations);
}

describe('explicação dos erros do terminal', () => {
  it('usa os parâmetros do erro', () => {
    expect(explain('cd nada')).toEqual(['O caminho “nada” não existe. Confira o nome com `ls`.']);
  });

  it('prefere o texto específico do comando', () => {
    expect(explain('rm docs')[0]).toContain('rm -r');
    expect(explain('cat docs')[0]).toContain('ls docs');
  });

  it('acrescenta a dica de maiúsculas e a sugestão de comando', () => {
    expect(explain('cd Docs')[1]).toBe(
      'Existe “docs”: o Linux diferencia letras maiúsculas de minúsculas.',
    );
    expect(explain('mkdri x')).toEqual([
      'O comando “mkdri” não existe. Digite `ajuda` para ver a lista.',
      'Você quis dizer `mkdir`?',
    ]);
  });

  it('comando do Windows e curinga sem resultado têm texto próprio', () => {
    expect(explain('dir')).toEqual(['“dir” é um comando do Windows. No Linux, use `ls`.']);
    expect(explain('mv *.log docs')[0]).toContain('Nenhum arquivo combina com o padrão “*.log”');
  });

  it('usa o nome do comando quando o erro não traz um', () => {
    expect(explain('mkdir')).toEqual([
      'O comando `mkdir` precisa de pelo menos um nome. Veja `ajuda mkdir`.',
    ]);
  });

  it('sem texto para o código, devolve vazio', () => {
    const error: TerminalError = { code: 'not_found', params: { path: 'x' } };
    expect(explainTerminalError(error, {})).toEqual([]);
  });
});

describe('explicação dos erros de rede', () => {
  it('a variação (reason) escolhe o texto mais específico', () => {
    const base: TerminalError = {
      code: 'network_unreachable',
      params: { target: '10.0.0.10', reason: 'no_route' },
      command: 'ping',
    };
    expect(explainTerminalError(base, explanations)[0]).toContain('não há gateway padrão');
    expect(
      explainTerminalError({ ...base, params: { reason: 'no_address' } }, explanations)[0],
    ).toContain('ainda não tem endereço IP');
    expect(
      explainTerminalError(
        { code: 'host_unreachable', params: { nexthop: '192.168.1.254', reason: 'gateway' } },
        explanations,
      )[0],
    ).toBe(
      'O gateway 192.168.1.254 não respondeu: nenhum equipamento da rede tem esse IP. Confira o gateway com `ip route`.',
    );
  });
});
