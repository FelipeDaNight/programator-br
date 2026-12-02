import type { Validator } from '@core/content/schemas';
import { networkRegistry } from '@sim/network';
import { createNetwork } from '@sim/network';
import { createShell, execute, type ShellState } from '@sim/terminal';
import { describe, expect, it } from 'vitest';
import { checkValidators, type ShellValidator } from './shell';

function run(...inputs: string[]): ShellState {
  let state = createShell({
    user: 'tecnico',
    cwd: '/home/tecnico',
    fs: { home: { tecnico: {} } },
    network: {
      sessionHost: 'pc',
      state: createNetwork({
        hosts: [
          { id: 'pc', name: 'PC-02', kind: 'pc', interfaces: [{ name: 'eth0', segment: 'lan' }] },
          {
            id: 'srv',
            name: 'Servidor',
            kind: 'server',
            interfaces: [{ name: 'eth0', segment: 'lan', address: '192.168.1.20/24' }],
            gateway: '192.168.1.1',
          },
          {
            id: 'rt',
            name: 'Roteador',
            kind: 'router',
            interfaces: [
              { name: 'eth0', segment: 'lan', address: '192.168.1.1/24' },
              { name: 'eth1', segment: 'dc', address: '10.0.0.1/24' },
            ],
          },
          {
            id: 'arq',
            name: 'Arquivos',
            kind: 'server',
            interfaces: [{ name: 'eth0', segment: 'dc', address: '10.0.0.10/24' }],
            gateway: '10.0.0.1',
          },
        ],
      }),
    },
  });
  for (const input of inputs) state = execute(state, input, networkRegistry).state;
  return state;
}

const check = (v: Validator & ShellValidator, state: ShellState) => checkValidators([v], state)[0];

const inSubnet = {
  type: 'net_iface_in_subnet',
  host: 'pc',
  iface: 'eth0',
  subnet: '192.168.1.0/24',
} as const;
const gateway = { type: 'net_default_gateway', host: 'pc', gateway: '192.168.1.1' } as const;
const pingSrv = { type: 'net_ping', from: 'pc', to: '192.168.1.20', expect: true } as const;
const pingArq = { type: 'net_ping', from: 'pc', to: '10.0.0.10', expect: true } as const;

describe('net_iface_in_subnet', () => {
  it('passa com IP e máscara da rede', () => {
    expect(check(inSubnet, run('ip addr add 192.168.1.11/24 dev eth0'))?.passed).toBe(true);
  });

  it('sem IP, máscara errada (quase acertou) e rede errada', () => {
    expect(check(inSubnet, run())?.message).toBe('A eth0 do PC-02 ainda não tem endereço IP.');
    expect(check(inSubnet, run('ip addr add 192.168.1.11 dev eth0'))?.message).toBe(
      'O IP 192.168.1.11 está na faixa certa, mas a máscara é /32; a rede 192.168.1.0/24 usa /24.',
    );
    expect(check(inSubnet, run('ip addr add 10.1.1.5/24 dev eth0'))?.message).toBe(
      'O endereço 10.1.1.5/24 não pertence à rede 192.168.1.0/24.',
    );
  });

  it('a mensagem do conteúdo vence o "quase acertou" (não entrega a resposta do chamado)', () => {
    const state = run('ip addr add 192.168.1.11/30 dev eth0');
    expect(check({ ...inSubnet, message: 'Fora da rede {subnet}.' }, state)?.message).toBe(
      'Fora da rede 192.168.1.0/24.',
    );
  });
});

describe('net_default_gateway', () => {
  it('ausente, errado e certo', () => {
    const base = 'ip addr add 192.168.1.11/24 dev eth0';
    expect(check(gateway, run(base))?.message).toBe('O PC-02 ainda não tem gateway padrão.');
    expect(check(gateway, run(base, 'ip route add default via 192.168.1.20'))?.message).toBe(
      'O gateway padrão do PC-02 é 192.168.1.20, mas deveria ser 192.168.1.1.',
    );
    expect(check(gateway, run(base, 'ip route add default via 192.168.1.1'))?.passed).toBe(true);
  });
});

describe('net_ping', () => {
  it('explica a causa quando não alcança', () => {
    expect(check(pingSrv, run())?.message).toBe('O PC-02 ainda não tem endereço IP.');
    expect(check(pingArq, run('ip addr add 192.168.1.11/24 dev eth0'))?.message).toBe(
      'O PC-02 não sabe chegar em 10.0.0.10: está fora da rede local e não há gateway padrão.',
    );
    const wrongGw = run(
      'ip addr add 192.168.1.11/24 dev eth0',
      'ip route add default via 192.168.1.20',
    );
    expect(check(pingArq, wrongGw)?.message).toBe(
      'O pacote foi entregue a Servidor, que não é roteador. Confira o gateway.',
    );
  });

  it('com a rede funcionando, ainda exige que o jogador teste com ping', () => {
    const configured = run('ip addr add 192.168.1.11/24 dev eth0');
    expect(check(pingSrv, configured)?.message).toBe(
      'A conexão já deve funcionar: rode `ping 192.168.1.20` para confirmar.',
    );
    expect(
      check(pingSrv, run('ip addr add 192.168.1.11/24 dev eth0', 'ping -c 1 192.168.1.20'))?.passed,
    ).toBe(true);
  });

  it('ping que falhou antes não conta', () => {
    const state = run('ping 192.168.1.20', 'ip addr add 192.168.1.11/24 dev eth0');
    expect(check(pingSrv, state)?.passed).toBe(false);
  });

  it('expect: false (não deveria alcançar)', () => {
    const blocked = { ...pingArq, expect: false } as const;
    expect(check(blocked, run('ip addr add 192.168.1.11/24 dev eth0'))?.passed).toBe(true);
    expect(
      check(
        blocked,
        run('ip addr add 192.168.1.11/24 dev eth0', 'ip route add default via 192.168.1.1'),
      )?.message,
    ).toBe('O PC-02 ainda alcança 10.0.0.10, e não deveria.');
  });
});
