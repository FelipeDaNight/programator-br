import { describe, expect, it } from 'vitest';
import { createShell, execute } from '../terminal/shell';
import type { OutputLine, ShellState } from '../terminal/types';
import { office } from './fixtures';
import { networkRegistry } from './index';
import { formatIp } from './ipv4';
import { getHost } from './model';

function run(...inputs: string[]): { state: ShellState; lines: OutputLine[]; exit: number } {
  let state = createShell({
    user: 'tecnico',
    cwd: '/home/tecnico',
    fs: { home: { tecnico: {} } },
    host: 'pc',
    network: { state: office(), sessionHost: 'pc' },
  });
  let lines: OutputLine[] = [];
  for (const input of inputs) {
    const result = execute(state, input, networkRegistry);
    state = result.state;
    lines = result.lines;
  }
  return { state, lines, exit: state.history.at(-1)?.exitCode ?? 0 };
}

const text = (lines: OutputLine[]) => lines.map((l) => l.text);
const errorOf = (lines: OutputLine[]) => lines.find((l) => l.error)?.error;
const pc = (state: ShellState) => {
  const host = state.network && getHost(state.network.state, 'pc');
  if (!host) throw new Error('sem pc');
  return host;
};

describe('ip addr', () => {
  it('show lista lo e eth0; add coloca o endereço', () => {
    expect(text(run('ip addr show').lines)).toEqual([
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN',
      '    inet 127.0.0.1/8 scope host lo',
      '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP',
      '    link/ether 52:54:00:00:01:01 brd ff:ff:ff:ff:ff:ff',
    ]);
    const { lines } = run('ip addr add 192.168.1.10/24 dev eth0', 'ip a');
    expect(text(lines)).toContain('    inet 192.168.1.10/24 brd 192.168.1.255 scope global eth0');
  });

  it('abreviações e show de uma interface', () => {
    expect(run('ip address show dev eth0').lines).toHaveLength(2);
    expect(run('ip a s eth0').lines).toHaveLength(2);
    expect(errorOf(run('ip a show eth9').lines)?.code).toBe('ip_no_device');
  });

  it('del troca a máscara; sem prefixo avisa (como no Linux)', () => {
    const { state } = run(
      'ip addr add 192.168.1.70/30 dev eth0',
      'ip addr del 192.168.1.70/30 dev eth0',
      'ip addr add 192.168.1.70/24 dev eth0',
    );
    expect(pc(state).interfaces[0]?.addresses).toEqual([{ ip: 3232235846, prefix: 24 }]);
    const wildcard = run(
      'ip addr add 192.168.1.70/24 dev eth0',
      'ip addr del 192.168.1.70 dev eth0',
    );
    expect(wildcard.exit).toBe(0);
    expect(wildcard.lines[0]?.text).toMatch(/^Warning: Executing wildcard deletion/);
  });

  it.each([
    [
      'ip addr add 192.168.1.300/24 dev eth0',
      'Error: any valid prefix is expected rather than "192.168.1.300/24".',
      'ip_invalid_address',
    ],
    [
      'ip addr add 192.168.1.10/24',
      'Not enough information: "dev" argument is required.',
      'ip_missing_dev',
    ],
    ['ip addr add 192.168.1.10/24 dev eth1', 'Cannot find device "eth1"', 'ip_no_device'],
    [
      'ip addr del 192.168.1.10/24 dev eth0',
      'RTNETLINK answers: Cannot assign requested address',
      'ip_address_not_found',
    ],
    ['ip addr foo', 'Command "foo" is unknown, try "ip address help".', 'ip_usage'],
    ['ip xpto', 'Object "xpto" is unknown, try "ip help".', 'ip_unknown_object'],
  ])('%s', (input, message, code) => {
    const { lines, exit } = run(input);
    expect(lines[0]?.text).toBe(message);
    expect(lines[0]?.error?.code).toBe(code);
    expect(exit).not.toBe(0);
  });

  it('mesmo IP duas vezes', () => {
    const { lines } = run(
      'ip addr add 192.168.1.10/30 dev eth0',
      'ip addr add 192.168.1.10/24 dev eth0',
    );
    expect(lines[0]?.text).toBe('Error: ipv4: Address already assigned.');
  });
});

describe('ip route', () => {
  const configured = [
    'ip addr add 192.168.1.10/24 dev eth0',
    'ip route add default via 192.168.1.1',
  ];

  it('add e show', () => {
    const { state, lines } = run(...configured, 'ip route');
    expect(formatIp(pc(state).gateway ?? 0)).toBe('192.168.1.1');
    expect(text(lines)).toEqual([
      'default via 192.168.1.1 dev eth0',
      '192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10',
    ]);
  });

  it('gateway fora da rede é recusado', () => {
    const { lines } = run(
      'ip addr add 192.168.1.70/30 dev eth0',
      'ip route add default via 192.168.1.1',
    );
    expect(lines[0]).toMatchObject({
      text: 'Error: Nexthop has invalid gateway.',
      error: { code: 'ip_invalid_gateway' },
    });
  });

  it('add duplicado, replace, del', () => {
    expect(run(...configured, 'ip route add default via 192.168.1.1').lines[0]?.text).toBe(
      'RTNETLINK answers: File exists',
    );
    const replaced = run(...configured, 'ip route replace default via 192.168.1.20');
    expect(formatIp(pc(replaced.state).gateway ?? 0)).toBe('192.168.1.20');
    expect(pc(run(...configured, 'ip route del default').state).gateway).toBeNull();
    expect(errorOf(run('ip route del default').lines)?.code).toBe('ip_route_not_found');
    expect(errorOf(run('ip route add 10.0.0.0/24 via 192.168.1.1').lines)?.code).toBe(
      'ip_route_unsupported',
    );
  });
});

describe('ping', () => {
  it('sucesso: 4 respostas e estatística', () => {
    const { lines, exit } = run('ip addr add 192.168.1.10/24 dev eth0', 'ping 192.168.1.20');
    expect(exit).toBe(0);
    expect(lines[0]?.text).toBe('PING 192.168.1.20 (192.168.1.20) 56(84) bytes of data.');
    expect(lines.filter((l) => l.text.startsWith('64 bytes from 192.168.1.20'))).toHaveLength(4);
    expect(text(lines)).toContain('4 packets transmitted, 4 received, 0% packet loss, time 3007ms');
  });

  it('-c muda a quantidade', () => {
    const { lines } = run('ip addr add 192.168.1.10/24 dev eth0', 'ping -c 2 192.168.1.20');
    expect(lines.filter((l) => l.text.startsWith('64 bytes'))).toHaveLength(2);
  });

  it('sem rota: Network is unreachable', () => {
    const { lines, exit } = run('ping 192.168.1.20');
    expect(lines).toEqual([
      {
        stream: 'stderr',
        text: 'ping: connect: Network is unreachable',
        error: {
          code: 'network_unreachable',
          params: { target: '192.168.1.20', reason: 'no_address' },
          command: 'ping',
        },
      },
    ]);
    expect(exit).toBe(2);
  });

  it('gateway errado: Destination Host Unreachable', () => {
    const { lines, exit } = run(
      'ip addr add 192.168.1.10/24 dev eth0',
      'ip route add default via 192.168.1.254',
      'ping 10.0.0.10',
    );
    expect(lines[1]?.text).toBe('From 192.168.1.10 icmp_seq=1 Destination Host Unreachable');
    expect(lines[1]?.error?.params).toMatchObject({ reason: 'gateway', nexthop: '192.168.1.254' });
    expect(text(lines)).toContain(
      '4 packets transmitted, 0 received, +4 errors, 100% packet loss, time 3007ms',
    );
    expect(exit).toBe(1);
  });

  it('nome em vez de IP e falta de destino', () => {
    expect(run('ping servidor').lines[0]?.text).toBe('ping: servidor: Name or service not known');
    expect(errorOf(run('ping').lines)?.code).toBe('missing_operand');
  });

  it('ajuda lista ip e ping; o terminal comum não tem', () => {
    expect(text(run('ajuda').lines).join('\n')).toMatch(/ping/);
    let state = createShell({ user: 'a', cwd: '/', fs: {} });
    state = execute(state, 'ping 1.1.1.1').state;
    expect(state.history[0]?.exitCode).toBe(127);
  });
});
