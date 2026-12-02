/**
 * Comandos de rede no estilo do Linux (iproute2): `ip` e `ping`.
 * As mensagens de erro seguem as reais; a explicação vem do conteúdo.
 */
import {
  err,
  invalidOption,
  out,
  parseOptions,
  type CommandResult,
  type CommandSpec,
} from '../terminal/commands/types';
import type { OutputLine, ShellNetwork, ShellState, TerminalError } from '../terminal/types';
import { broadcastOf, formatCidr, formatIp, parseCidr, parseIp, type Cidr } from './ipv4';
import {
  getHost,
  getInterface,
  updateHost,
  updateInterface,
  type Host,
  type Interface,
} from './model';
import {
  connectedRoutes,
  gatewayInterface,
  ping as simulatePing,
  type PingResult,
} from './routing';

type Fail = (
  text: string,
  code: TerminalError['code'],
  params?: Record<string, string>,
) => CommandResult;

const fail: Fail = (text, code, params = {}) => ({ lines: [err(text, code, params)], exitCode: 2 });

/** Abreviações aceitas pelo iproute2: `ip a`, `ip addr`, `ip ro`... */
function matches(word: string, full: string, minLength = 1): boolean {
  return word.length >= minLength && full.startsWith(word);
}

interface Session {
  network: ShellNetwork;
  host: Host;
}

function sessionOf(state: ShellState): Session | null {
  const network = state.network;
  const host = network ? getHost(network.state, network.sessionHost) : null;
  return network && host ? { network, host } : null;
}

function withHost(session: Session, host: Host): Partial<ShellState> {
  return {
    network: {
      ...session.network,
      state: updateHost(session.network.state, host.id, () => host),
    },
  };
}

const inetLine = (address: Cidr, iface: string): OutputLine => {
  const brd =
    address.prefix < 31 ? ` brd ${formatIp(broadcastOf(address.ip, address.prefix))}` : '';
  const cidr = formatCidr(address);
  return {
    stream: 'stdout',
    text: `    inet ${cidr}${brd} scope global ${iface}`,
    spans: [
      { text: '    inet ' },
      { text: cidr, style: 'accent' },
      { text: `${brd} scope global ${iface}` },
    ],
  };
};

function showInterface(iface: Interface, index: number): OutputLine[] {
  return [
    {
      stream: 'stdout',
      text: `${String(index)}: ${iface.name}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP`,
      spans: [
        { text: `${String(index)}: ` },
        { text: iface.name, style: 'dir' },
        { text: ': <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP' },
      ],
    },
    out(`    link/ether ${iface.mac} brd ff:ff:ff:ff:ff:ff`),
    ...iface.addresses.map((a) => inetLine(a, iface.name)),
  ];
}

const LOOPBACK: OutputLine[] = [
  out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN'),
  out('    inet 127.0.0.1/8 scope host lo'),
];

/** Lê `ENDEREÇO dev IFACE` (em qualquer ordem). */
function parseAddressArgs(
  session: Session,
  args: readonly string[],
): { address: Cidr; iface: Interface; prefixGiven: boolean } | CommandResult {
  let addressText: string | null = null;
  let devName: string | null = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === 'dev') {
      devName = args[i + 1] ?? null;
      i++;
    } else if (arg === 'local') {
      continue;
    } else if (addressText === null) {
      addressText = arg;
    } else {
      return fail(`Error: either "local" is duplicate, or "${arg}" is a garbage.`, 'ip_usage', {
        token: arg,
      });
    }
  }
  if (addressText === null) {
    return fail('Command line is not complete. Try option "help"', 'ip_usage');
  }
  const address = parseCidr(addressText);
  if (!address) {
    return fail(
      `Error: any valid prefix is expected rather than "${addressText}".`,
      'ip_invalid_address',
      { token: addressText },
    );
  }
  if (devName === null) {
    return fail('Not enough information: "dev" argument is required.', 'ip_missing_dev');
  }
  const iface = getInterface(session.host, devName);
  if (!iface) return fail(`Cannot find device "${devName}"`, 'ip_no_device', { token: devName });
  return { address, iface, prefixGiven: addressText.includes('/') };
}

function ipAddress(session: Session, args: readonly string[]): CommandResult {
  const [command = 'show', ...rest] = args;

  if (matches(command, 'show') || matches(command, 'list')) {
    const dev = rest[0] === 'dev' ? rest[1] : rest[0];
    const ifaces = session.host.interfaces;
    if (dev !== undefined) {
      const index = ifaces.findIndex((i) => i.name === dev);
      const iface = ifaces[index];
      if (dev === 'lo') return { lines: LOOPBACK, exitCode: 0 };
      if (!iface) {
        return {
          lines: [err(`Device "${dev}" does not exist.`, 'ip_no_device', { token: dev })],
          exitCode: 1,
        };
      }
      return { lines: showInterface(iface, index + 2), exitCode: 0 };
    }
    return {
      lines: [...LOOPBACK, ...ifaces.flatMap((i, n) => showInterface(i, n + 2))],
      exitCode: 0,
    };
  }

  if (matches(command, 'add')) {
    const parsed = parseAddressArgs(session, rest);
    if ('lines' in parsed) return parsed;
    const { address, iface } = parsed;
    if (iface.addresses.some((a) => a.ip === address.ip)) {
      return fail('Error: ipv4: Address already assigned.', 'ip_address_exists', {
        token: formatIp(address.ip),
        iface: iface.name,
      });
    }
    const host = updateInterface(session.host, iface.name, (i) => ({
      ...i,
      addresses: [...i.addresses, address],
    }));
    return { lines: [], exitCode: 0, state: withHost(session, host) };
  }

  if (matches(command, 'delete', 3)) {
    const parsed = parseAddressArgs(session, rest);
    if ('lines' in parsed) return parsed;
    const { address, iface, prefixGiven } = parsed;
    const target = iface.addresses.find(
      (a) => a.ip === address.ip && (!prefixGiven || a.prefix === address.prefix),
    );
    if (!target) {
      return fail('RTNETLINK answers: Cannot assign requested address', 'ip_address_not_found', {
        token: formatCidr(address),
        iface: iface.name,
      });
    }
    const host = updateInterface(session.host, iface.name, (i) => ({
      ...i,
      addresses: i.addresses.filter((a) => a !== target),
    }));
    const lines = prefixGiven
      ? []
      : [
          {
            stream: 'stderr' as const,
            text: `Warning: Executing wildcard deletion to stay compatible with old scripts.\n         Explicitly specify the prefix length (${formatCidr(target)}) to avoid this warning.`,
          },
        ];
    return { lines, exitCode: 0, state: withHost(session, host) };
  }

  return fail(`Command "${command}" is unknown, try "ip address help".`, 'ip_usage', {
    token: command,
  });
}

function routeLines(host: Host): OutputLine[] {
  const lines: OutputLine[] = [];
  if (host.gateway !== null) {
    const dev = gatewayInterface(host)?.name ?? host.interfaces[0]?.name ?? 'eth0';
    const gw = formatIp(host.gateway);
    lines.push({
      stream: 'stdout',
      text: `default via ${gw} dev ${dev}`,
      spans: [{ text: 'default via ' }, { text: gw, style: 'accent' }, { text: ` dev ${dev}` }],
    });
  }
  for (const route of connectedRoutes(host)) {
    lines.push(
      out(
        `${formatCidr(route.network)} dev ${route.iface.name} proto kernel scope link src ${formatIp(route.src)}`,
      ),
    );
  }
  return lines;
}

/** Lê `default via IP [dev IFACE]`. */
function parseDefaultRoute(
  session: Session,
  args: readonly string[],
): { gateway: number; dev: Interface | null } | CommandResult {
  const [destination, ...rest] = args;
  if (destination === undefined) {
    return fail('Command line is not complete. Try option "help"', 'ip_usage');
  }
  if (destination !== 'default' && destination !== '0.0.0.0/0') {
    return fail(
      `ip: este simulador só configura a rota "default" (recebeu "${destination}").`,
      'ip_route_unsupported',
      { token: destination },
    );
  }
  let gatewayText: string | null = null;
  let devName: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i] ?? '';
    const value = rest[i + 1];
    if (arg === 'via' && value !== undefined) gatewayText = value;
    else if (arg === 'dev' && value !== undefined) devName = value;
    else
      return fail(`Error: either "to" is duplicate, or "${arg}" is a garbage.`, 'ip_usage', {
        token: arg,
      });
    i++;
  }
  if (gatewayText === null) {
    return fail('Command line is not complete. Try option "help"', 'ip_usage');
  }
  const gateway = parseIp(gatewayText);
  if (gateway === null) {
    return fail(
      `Error: inet address is expected rather than "${gatewayText}".`,
      'ip_invalid_address',
      {
        token: gatewayText,
      },
    );
  }
  const dev = devName === null ? null : getInterface(session.host, devName);
  if (devName !== null && !dev) {
    return fail(`Cannot find device "${devName}"`, 'ip_no_device', { token: devName });
  }
  return { gateway, dev };
}

function ipRoute(session: Session, args: readonly string[]): CommandResult {
  const [command = 'show', ...rest] = args;
  const { host } = session;

  if (matches(command, 'show') || matches(command, 'list')) {
    return { lines: routeLines(host), exitCode: 0 };
  }

  const isAdd = matches(command, 'add');
  const isReplace = matches(command, 'replace', 3) || matches(command, 'change', 3);
  if (isAdd || isReplace) {
    const parsed = parseDefaultRoute(session, rest);
    if ('lines' in parsed) return parsed;
    if (isAdd && host.gateway !== null) {
      return fail('RTNETLINK answers: File exists', 'ip_route_exists', {
        gateway: formatIp(host.gateway),
      });
    }
    // O gateway precisa estar numa rede da interface (o Linux recusa o contrário).
    const candidate: Host = { ...host, gateway: parsed.gateway };
    const via = gatewayInterface(candidate);
    if (!via || (parsed.dev && parsed.dev.name !== via.name)) {
      return fail('Error: Nexthop has invalid gateway.', 'ip_invalid_gateway', {
        gateway: formatIp(parsed.gateway),
      });
    }
    return { lines: [], exitCode: 0, state: withHost(session, candidate) };
  }

  if (matches(command, 'delete', 3)) {
    const [destination] = rest;
    if (destination !== 'default' && destination !== '0.0.0.0/0') {
      return fail(
        `ip: este simulador só configura a rota "default" (recebeu "${destination ?? ''}").`,
        'ip_route_unsupported',
        { token: destination ?? '' },
      );
    }
    if (host.gateway === null) {
      return fail('RTNETLINK answers: No such process', 'ip_route_not_found');
    }
    return { lines: [], exitCode: 0, state: withHost(session, { ...host, gateway: null }) };
  }

  return fail(`Command "${command}" is unknown, try "ip route help".`, 'ip_usage', {
    token: command,
  });
}

const IP_USAGE = [
  'Uso: ip OBJETO COMANDO',
  '  ip addr show                          mostra as interfaces e os IPs',
  '  ip addr add 192.168.1.10/24 dev eth0  adiciona um IP com máscara',
  '  ip addr del 192.168.1.10/24 dev eth0  remove um IP',
  '  ip route show                         mostra as rotas',
  '  ip route add default via 192.168.1.1  define o gateway padrão',
  '  ip route del default                  remove o gateway padrão',
];

export const ip: CommandSpec = {
  name: 'ip',
  summary: 'Mostra e configura endereços IP e rotas',
  usage: 'ip addr show | ip addr add IP/MÁSCARA dev eth0 | ip route add default via IP',
  example: 'ip addr add 192.168.1.10/24 dev eth0',
  completes: 'none',
  run: ({ state, args }) => {
    const session = sessionOf(state);
    if (!session) return fail('ip: não há rede neste computador.', 'ip_usage');
    // Opções globais comuns que não mudam nada aqui (-4, -c de cores, -br...).
    const rest = args.filter((a) => !['-4', '-c', '-color', '-br', '-brief'].includes(a));
    const unknown = rest.find((a) => a.startsWith('-'));
    if (unknown)
      return fail(`Option "${unknown}" is unknown, try "ip -help".`, 'invalid_option', {
        option: unknown.slice(1),
      });
    const [object, ...objectArgs] = rest;
    if (object === undefined || object === 'help' || object === '-help') {
      return { lines: IP_USAGE.map(out), exitCode: object === undefined ? 1 : 0 };
    }
    if (matches(object, 'address')) return ipAddress(session, objectArgs);
    if (matches(object, 'route')) return ipRoute(session, objectArgs);
    return fail(`Object "${object}" is unknown, try "ip help".`, 'ip_unknown_object', {
      token: object,
    });
  },
};

// ─── ping ──────────────────────────────────────────────────────────────────

const DEFAULT_COUNT = 4;
const MAX_COUNT = 10;

/** Tempo de resposta "realista" e determinístico. */
const rtt = (hops: number, seq: number) => 0.04 + hops * 0.38 + ((seq * 37) % 11) * 0.011;

function statistics(target: string, count: number, received: number, errors = 0): OutputLine[] {
  const loss = Math.round(((count - received) / count) * 100);
  const errorsText = errors > 0 ? `, +${String(errors)} errors` : '';
  return [
    out(''),
    out(`--- ${target} ping statistics ---`),
    out(
      `${String(count)} packets transmitted, ${String(received)} received${errorsText}, ${String(loss)}% packet loss, time ${String((count - 1) * 1001 + 4)}ms`,
    ),
  ];
}

function pingFailureLines(
  result: Exclude<PingResult, { ok: true }>,
  target: string,
  count: number,
  ownerName: (id: string) => string,
  fromId: string,
) {
  // Erros de rota no próprio computador aparecem na hora; num roteador, viram perda de pacotes.
  const local =
    result.direction === 'out' && (result.at === fromId || result.reason === 'host_unreachable');
  if (result.direction === 'out' && local) {
    switch (result.reason) {
      case 'no_address':
      case 'no_route':
        return {
          lines: [
            err('ping: connect: Network is unreachable', 'network_unreachable', {
              target,
              reason: result.reason,
            }),
          ],
          exitCode: 2,
        };
      case 'gateway_off_link':
        return {
          lines: [
            err('ping: connect: Network is unreachable', 'gateway_unreachable', {
              target,
              gateway: formatIp(result.gateway),
            }),
          ],
          exitCode: 2,
        };
      case 'host_unreachable': {
        const from = formatIp(result.src);
        const lines: OutputLine[] = [out(`PING ${target} (${target}) 56(84) bytes of data.`)];
        for (let seq = 1; seq <= count; seq++) {
          lines.push({
            stream: 'stdout',
            text: `From ${from} icmp_seq=${String(seq)} Destination Host Unreachable`,
            ...(seq === 1 && {
              error: {
                code: 'host_unreachable',
                params: {
                  target,
                  nexthop: formatIp(result.nexthop),
                  reason: result.viaGateway ? 'gateway' : 'host',
                },
              },
            }),
          });
        }
        return { lines: [...lines, ...statistics(target, count, 0, count)], exitCode: 1 };
      }
      default:
        break;
    }
  }
  // Os pacotes saem, mas nenhuma resposta volta: o ping só mostra a perda.
  const reason = result.direction === 'back' ? 'no_return' : result.reason;
  const stats = statistics(target, count, 0);
  const last = stats.at(-1);
  if (last) {
    stats[stats.length - 1] = {
      ...last,
      stream: 'stderr',
      error: { code: 'no_reply', params: { target, reason, at: ownerName(result.at) } },
    };
  }
  return {
    lines: [out(`PING ${target} (${target}) 56(84) bytes of data.`), ...stats],
    exitCode: 1,
  };
}

export const ping: CommandSpec = {
  name: 'ping',
  summary:
    'Testa se outro computador responde (envia 4 pacotes; no Linux real, continua até Ctrl+C)',
  usage: 'ping [-c QUANTIDADE] IP',
  example: 'ping 192.168.1.20',
  completes: 'none',
  run: ({ state, args }) => {
    const session = sessionOf(state);
    if (!session) return fail('ping: não há rede neste computador.', 'network_unreachable');

    // `-c N` leva um valor: trata antes das outras opções.
    let count = DEFAULT_COUNT;
    const rest: string[] = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i] ?? '';
      if (arg === '-c') {
        const value = Number(args[i + 1]);
        if (!Number.isInteger(value) || value < 1) {
          return fail(`ping: invalid argument: '${args[i + 1] ?? ''}'`, 'invalid_option', {
            option: 'c',
          });
        }
        count = Math.min(value, MAX_COUNT);
        i++;
      } else {
        rest.push(arg);
      }
    }
    const { operands, invalid } = parseOptions(rest, '');
    if (invalid) return invalidOption('ping', invalid);
    const [target] = operands;
    if (target === undefined) {
      return fail('ping: usage error: Destination address required', 'missing_operand', {
        command: 'ping',
      });
    }
    const dst = parseIp(target);
    if (dst === null) {
      return fail(`ping: ${target}: Name or service not known`, 'unknown_host', { target });
    }

    const result = simulatePing(session.network.state, session.host.id, dst);
    if (!result.ok) {
      return pingFailureLines(
        result,
        target,
        count,
        (id) => getHost(session.network.state, id)?.name ?? id,
        session.host.id,
      );
    }

    const times = Array.from({ length: count }, (_, i) => rtt(result.hops, i + 1));
    const lines: OutputLine[] = [out(`PING ${target} (${target}) 56(84) bytes of data.`)];
    times.forEach((time, i) => {
      lines.push(
        out(
          `64 bytes from ${target}: icmp_seq=${String(i + 1)} ttl=${String(result.ttl)} time=${time.toFixed(3)} ms`,
        ),
      );
    });
    const avg = times.reduce((a, b) => a + b, 0) / count;
    const mdev = Math.sqrt(times.reduce((a, t) => a + (t - avg) ** 2, 0) / count);
    lines.push(
      ...statistics(target, count, count),
      out(
        `rtt min/avg/max/mdev = ${Math.min(...times).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...times).toFixed(3)}/${mdev.toFixed(3)} ms`,
      ),
    );
    return { lines, exitCode: 0, targets: [] };
  },
};
