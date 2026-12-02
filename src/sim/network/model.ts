/** Topologia de rede: hosts, interfaces e segmentos (switches). Estado imutável. */
import { parseCidr, parseIp, type Cidr } from './ipv4';

export type HostKind = 'pc' | 'server' | 'router';

export interface Interface {
  name: string;
  /** Segmento L2 (um switch): interfaces no mesmo segmento se enxergam. */
  segment: string;
  addresses: readonly Cidr[];
  mac: string;
}

export interface Host {
  id: string;
  name: string;
  kind: HostKind;
  interfaces: readonly Interface[];
  /** Gateway padrão (rota default), ou null. */
  gateway: number | null;
}

export interface NetworkState {
  hosts: readonly Host[];
}

/** Formato do conteúdo (initialState.kind = "network"). */
export interface NetworkInput {
  hosts: readonly {
    id: string;
    name: string;
    kind: HostKind;
    interfaces: readonly { name: string; segment: string; address?: string | undefined }[];
    gateway?: string | undefined;
  }[];
}

const hex = (n: number) => n.toString(16).padStart(2, '0');

export function createNetwork(input: NetworkInput): NetworkState {
  return {
    hosts: input.hosts.map((host, h) => ({
      id: host.id,
      name: host.name,
      kind: host.kind,
      gateway: host.gateway === undefined ? null : parseIp(host.gateway),
      interfaces: host.interfaces.map((iface, i) => {
        const address = iface.address === undefined ? null : parseCidr(iface.address);
        return {
          name: iface.name,
          segment: iface.segment,
          addresses: address ? [address] : [],
          mac: `52:54:00:00:${hex(h + 1)}:${hex(i + 1)}`,
        };
      }),
    })),
  };
}

export function getHost(net: NetworkState, id: string): Host | null {
  return net.hosts.find((h) => h.id === id) ?? null;
}

export function getInterface(host: Host, name: string): Interface | null {
  return host.interfaces.find((i) => i.name === name) ?? null;
}

export function updateHost(
  net: NetworkState,
  id: string,
  change: (host: Host) => Host,
): NetworkState {
  return { hosts: net.hosts.map((h) => (h.id === id ? change(h) : h)) };
}

export function updateInterface(
  host: Host,
  name: string,
  change: (iface: Interface) => Interface,
): Host {
  return { ...host, interfaces: host.interfaces.map((i) => (i.name === name ? change(i) : i)) };
}

/** O host tem esse IP em alguma interface? (modelo "weak host" do Linux) */
export const ownsIp = (host: Host, ip: number) =>
  host.interfaces.some((i) => i.addresses.some((a) => a.ip === ip));
