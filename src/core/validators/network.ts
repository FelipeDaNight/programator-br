/**
 * Executores dos validadores de rede. Olham a configuração dos hosts e
 * simulam o ping; `net_ping` também exige que o jogador tenha testado.
 */
import type { Validator } from '@core/content/schemas';
import {
  formatCidr,
  formatIp,
  getHost,
  getInterface,
  inSubnet,
  parseCidr,
  parseIp,
  simulatePing,
  subnetOf,
  type Host,
  type NetworkState,
  type PingResult,
} from '@sim/network';
import type { ShellState } from '@sim/terminal';
import { fail, interpolate, pass, type ValidatorResult } from './types';

export const NETWORK_VALIDATOR_TYPES = [
  'net_ping',
  'net_iface_in_subnet',
  'net_default_gateway',
] as const;

export type NetworkValidator = Extract<
  Validator,
  { type: (typeof NETWORK_VALIDATOR_TYPES)[number] }
>;

export function isNetworkValidator(validator: Validator): validator is NetworkValidator {
  return (NETWORK_VALIDATOR_TYPES as readonly string[]).includes(validator.type);
}

/** Por que o ping não funciona, em português. */
export function describePingFailure(
  net: NetworkState,
  host: Host,
  target: string,
  result: Exclude<PingResult, { ok: true }>,
): string {
  const nameOf = (id: string) => getHost(net, id)?.name ?? id;
  if (result.direction === 'back') {
    return `O pacote chega em ${target}, mas a resposta não consegue voltar até o ${host.name}: confira o IP e a máscara dele.`;
  }
  switch (result.reason) {
    case 'no_address':
      return `O ${host.name} ainda não tem endereço IP.`;
    case 'no_route':
      return result.at === host.id
        ? `O ${host.name} não sabe chegar em ${target}: está fora da rede local e não há gateway padrão.`
        : `O pacote parou em ${nameOf(result.at)}, que não sabe chegar em ${target}.`;
    case 'gateway_off_link': {
      const networks = host.interfaces
        .flatMap((i) => i.addresses.map((a) => formatCidr(subnetOf(a))))
        .join(', ');
      return `O gateway ${formatIp(result.gateway)} está fora da rede do ${host.name} (${networks || 'sem IP'}). Confira a máscara.`;
    }
    case 'host_unreachable':
      return result.viaGateway
        ? `O gateway ${formatIp(result.nexthop)} não respondeu: nenhum equipamento da rede tem esse IP.`
        : `Ninguém respondeu pelo endereço ${formatIp(result.nexthop)} na rede local.`;
    case 'not_router':
      return `O pacote foi entregue a ${nameOf(result.at)}, que não é roteador. Confira o gateway.`;
    case 'ttl_exceeded':
      return 'O pacote ficou dando voltas na rede até expirar.';
  }
}

function checkPing(
  v: Extract<NetworkValidator, { type: 'net_ping' }>,
  net: NetworkState,
  host: Host,
  state: ShellState,
): ValidatorResult {
  const dst = parseIp(v.to);
  if (dst === null) return fail(`IP inválido no validador: ${v.to}.`, v.concept);
  const result = simulatePing(net, host.id, dst);

  if (!v.expect) {
    return result.ok
      ? fail(v.message ?? `O ${host.name} ainda alcança ${v.to}, e não deveria.`, v.concept)
      : pass(v.concept);
  }
  if (!result.ok) {
    // A mensagem do conteúdo (num chamado) não entrega a causa: diagnosticar é o desafio.
    return fail(
      v.message === undefined
        ? describePingFailure(net, host, v.to, result)
        : interpolate(v.message, { to: v.to }),
      v.concept,
    );
  }
  // A rede funciona; falta o jogador confirmar com um ping (o terminal está no próprio host).
  const tested =
    state.network?.sessionHost !== host.id ||
    state.history.some((h) => h.command === 'ping' && h.exitCode === 0 && h.args.includes(v.to));
  return tested
    ? pass(v.concept)
    : fail(`A conexão já deve funcionar: rode \`ping ${v.to}\` para confirmar.`, v.concept);
}

export function checkNetwork(v: NetworkValidator, state: ShellState): ValidatorResult {
  const net = state.network?.state;
  const hostId = v.type === 'net_ping' ? v.from : v.host;
  const host = net ? getHost(net, hostId) : null;
  if (!net || !host) return fail(`O host "${hostId}" não existe nesta rede.`, v.concept);

  switch (v.type) {
    case 'net_ping':
      return checkPing(v, net, host, state);

    case 'net_iface_in_subnet': {
      const iface = getInterface(host, v.iface);
      const subnet = parseCidr(v.subnet);
      if (!iface || !subnet) return fail(`A interface ${v.iface} não existe.`, v.concept);
      const wanted = subnetOf(subnet);
      const exact = iface.addresses.some(
        (a) => a.prefix === wanted.prefix && inSubnet(a.ip, wanted.ip, wanted.prefix),
      );
      if (exact) return pass(v.concept);
      // Num chamado, o defeito pode já vir no estado inicial: a mensagem do conteúdo
      // vence o "quase acertou", que entregaria a resposta.
      if (v.message !== undefined) {
        return fail(interpolate(v.message, { subnet: v.subnet }), v.concept);
      }
      const [first] = iface.addresses;
      if (!first) {
        return fail(`A ${iface.name} do ${host.name} ainda não tem endereço IP.`, v.concept);
      }
      // Quase acertou: IP da faixa certa, máscara errada.
      const sameRange = iface.addresses.find((a) => inSubnet(a.ip, wanted.ip, wanted.prefix));
      if (sameRange) {
        return fail(
          `O IP ${formatIp(sameRange.ip)} está na faixa certa, mas a máscara é /${String(sameRange.prefix)}; a rede ${v.subnet} usa /${String(wanted.prefix)}.`,
          v.concept,
        );
      }
      return fail(`O endereço ${formatCidr(first)} não pertence à rede ${v.subnet}.`, v.concept);
    }

    case 'net_default_gateway': {
      if (host.gateway !== null && formatIp(host.gateway) === v.gateway) return pass(v.concept);
      const custom =
        v.message === undefined ? null : interpolate(v.message, { expected: v.gateway });
      if (host.gateway === null) {
        return fail(custom ?? `O ${host.name} ainda não tem gateway padrão.`, v.concept);
      }
      return fail(
        custom ??
          `O gateway padrão do ${host.name} é ${formatIp(host.gateway)}, mas deveria ser ${v.gateway}.`,
        v.concept,
      );
    }
  }
}
