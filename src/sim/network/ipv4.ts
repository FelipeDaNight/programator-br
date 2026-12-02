/** Endereços IPv4 como inteiros sem sinal de 32 bits. Funções puras. */

export interface Cidr {
  ip: number;
  prefix: number;
}

/** "192.168.1.10" → número; null se não for um IPv4 válido. */
export function parseIp(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

export function formatIp(ip: number): string {
  return [24, 16, 8, 0].map((shift) => String((ip >>> shift) & 255)).join('.');
}

/** "192.168.1.10/24" → { ip, prefix }. Sem "/", o prefixo é 32 (como no `ip addr add`). */
export function parseCidr(text: string, defaultPrefix = 32): Cidr | null {
  const [ipText = '', prefixText, extra] = text.split('/');
  if (extra !== undefined) return null;
  const ip = parseIp(ipText);
  if (ip === null) return null;
  if (prefixText === undefined) return { ip, prefix: defaultPrefix };
  if (!/^\d{1,2}$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  return prefix <= 32 ? { ip, prefix } : null;
}

export const formatCidr = ({ ip, prefix }: Cidr) => `${formatIp(ip)}/${String(prefix)}`;

export function maskOf(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

export const networkOf = (ip: number, prefix: number) => (ip & maskOf(prefix)) >>> 0;

export const broadcastOf = (ip: number, prefix: number) =>
  (networkOf(ip, prefix) | (~maskOf(prefix) >>> 0)) >>> 0;

/** O IP pertence à rede `net/prefix`? */
export const inSubnet = (ip: number, net: number, prefix: number) =>
  networkOf(ip, prefix) === networkOf(net, prefix);

/** Rede de um endereço configurado: 192.168.1.70/30 → 192.168.1.68/30. */
export const subnetOf = ({ ip, prefix }: Cidr): Cidr => ({ ip: networkOf(ip, prefix), prefix });

export const isLoopback = (ip: number) => ip >>> 24 === 127;
