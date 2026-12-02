/** Decisão de rota e entrega de pacotes, passo a passo, sem aleatoriedade. */
import { inSubnet, isLoopback, subnetOf, type Cidr } from './ipv4';
import { getHost, ownsIp, type Host, type Interface, type NetworkState } from './model';

export interface ConnectedRoute {
  network: Cidr;
  iface: Interface;
  /** Endereço de origem usado nessa rede. */
  src: number;
}

/** Uma rota por endereço configurado (a "rede diretamente conectada"). */
export function connectedRoutes(host: Host): ConnectedRoute[] {
  return host.interfaces.flatMap((iface) =>
    iface.addresses.map((address) => ({ network: subnetOf(address), iface, src: address.ip })),
  );
}

/** Rota conectada mais específica que contém o IP. */
function bestConnected(host: Host, ip: number): ConnectedRoute | null {
  let best: ConnectedRoute | null = null;
  for (const route of connectedRoutes(host)) {
    if (inSubnet(ip, route.network.ip, route.network.prefix)) {
      if (!best || route.network.prefix > best.network.prefix) best = route;
    }
  }
  return best;
}

export type RouteDecision =
  | { kind: 'local' }
  | { kind: 'forward'; iface: Interface; nexthop: number; src: number; viaGateway: boolean }
  | { kind: 'no_address' }
  | { kind: 'no_route' }
  | { kind: 'gateway_off_link'; gateway: number };

export function decideRoute(host: Host, dst: number): RouteDecision {
  if (isLoopback(dst) || ownsIp(host, dst)) return { kind: 'local' };
  const direct = bestConnected(host, dst);
  if (direct) {
    return {
      kind: 'forward',
      iface: direct.iface,
      nexthop: dst,
      src: direct.src,
      viaGateway: false,
    };
  }
  if (host.gateway === null) {
    return connectedRoutes(host).length === 0 ? { kind: 'no_address' } : { kind: 'no_route' };
  }
  const toGateway = bestConnected(host, host.gateway);
  if (!toGateway) return { kind: 'gateway_off_link', gateway: host.gateway };
  return {
    kind: 'forward',
    iface: toGateway.iface,
    nexthop: host.gateway,
    src: toGateway.src,
    viaGateway: true,
  };
}

/** Interface do gateway padrão, se ele estiver numa rede conectada. */
export function gatewayInterface(host: Host): Interface | null {
  return host.gateway === null ? null : (bestConnected(host, host.gateway)?.iface ?? null);
}

export type DeliveryFailure =
  | { reason: 'no_address' | 'no_route'; at: string }
  | { reason: 'gateway_off_link'; at: string; gateway: number }
  /** Ninguém no segmento responde pelo próximo salto (ARP sem resposta). */
  | { reason: 'host_unreachable'; at: string; nexthop: number; src: number; viaGateway: boolean }
  /** O pacote chegou a um host que não é roteador e não é o destino. */
  | { reason: 'not_router'; at: string }
  | { reason: 'ttl_exceeded'; at: string };

export type Delivery =
  { ok: true; hostId: string; hops: number } | ({ ok: false } & DeliveryFailure);

const MAX_HOPS = 16;

/** Leva um pacote de `fromId` até `dst`, salto a salto. */
export function deliver(net: NetworkState, fromId: string, dst: number): Delivery {
  let currentId = fromId;
  for (let hops = 0; hops <= MAX_HOPS; hops++) {
    const host = getHost(net, currentId);
    if (!host) return { ok: false, reason: 'no_route', at: currentId };
    if (isLoopback(dst) ? hops === 0 : ownsIp(host, dst))
      return { ok: true, hostId: host.id, hops };
    if (hops > 0 && host.kind !== 'router') return { ok: false, reason: 'not_router', at: host.id };

    const route = decideRoute(host, dst);
    if (route.kind === 'local') return { ok: true, hostId: host.id, hops };
    if (route.kind === 'gateway_off_link')
      return { ok: false, ...route, reason: route.kind, at: host.id };
    if (route.kind !== 'forward') return { ok: false, reason: route.kind, at: host.id };

    const next = net.hosts.find(
      (h) =>
        h.id !== host.id &&
        h.interfaces.some(
          (i) =>
            i.segment === route.iface.segment && i.addresses.some((a) => a.ip === route.nexthop),
        ),
    );
    if (!next) {
      return {
        ok: false,
        reason: 'host_unreachable',
        at: host.id,
        nexthop: route.nexthop,
        src: route.src,
        viaGateway: route.viaGateway,
      };
    }
    currentId = next.id;
  }
  return { ok: false, reason: 'ttl_exceeded', at: currentId };
}

export type PingResult =
  | { ok: true; ttl: number; hops: number; src: number }
  /** A ida falhou. */
  | ({ ok: false; direction: 'out' } & DeliveryFailure)
  /** O pacote chegou em `at`, mas a resposta não voltou. */
  | ({ ok: false; direction: 'back'; at: string } & { reply: DeliveryFailure | null });

/** Ida e volta, como um ping de verdade. */
export function ping(net: NetworkState, fromId: string, dst: number): PingResult {
  const host = getHost(net, fromId);
  if (!host) return { ok: false, direction: 'out', reason: 'no_route', at: fromId };
  const route = decideRoute(host, dst);
  const src = route.kind === 'forward' ? route.src : dst;

  const out = deliver(net, fromId, dst);
  if (!out.ok) return { ...out, direction: 'out' };
  if (out.hostId === fromId) return { ok: true, ttl: 64, hops: 0, src };

  const back = deliver(net, out.hostId, src);
  if (!back.ok) return { ok: false, direction: 'back', at: out.hostId, reply: back };
  if (back.hostId !== fromId) {
    return { ok: false, direction: 'back', at: out.hostId, reply: null };
  }
  // Cada roteador no caminho de volta desconta 1 do TTL da resposta.
  return { ok: true, ttl: 64 - Math.max(0, back.hops - 1), hops: out.hops, src };
}
