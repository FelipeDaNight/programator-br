import { describe, expect, it } from 'vitest';
import { broadcastOf, formatCidr, formatIp, inSubnet, parseCidr, parseIp, subnetOf } from './ipv4';

describe('ipv4', () => {
  it('converte texto ↔ número', () => {
    expect(formatIp(parseIp('192.168.1.10') ?? 0)).toBe('192.168.1.10');
    expect(parseIp('255.255.255.255')).toBe(0xffffffff);
    for (const bad of [
      '192.168.1',
      '192.168.1.256',
      '1.2.3.4.5',
      'a.b.c.d',
      '1..2.3',
      ' 1.2.3.4',
    ]) {
      expect(parseIp(bad), bad).toBeNull();
    }
  });

  it('CIDR: sem prefixo vira /32, como no ip addr add', () => {
    expect(parseCidr('192.168.1.10/24')).toEqual({ ip: parseIp('192.168.1.10'), prefix: 24 });
    expect(parseCidr('192.168.1.10')?.prefix).toBe(32);
    expect(parseCidr('192.168.1.10/33')).toBeNull();
    expect(parseCidr('192.168.1.10/2/4')).toBeNull();
  });

  it('rede, broadcast e pertinência', () => {
    const pc = parseCidr('192.168.1.70/30');
    if (!pc) throw new Error();
    expect(formatCidr(subnetOf(pc))).toBe('192.168.1.68/30');
    expect(formatIp(broadcastOf(pc.ip, pc.prefix))).toBe('192.168.1.71');
    const gw = parseIp('192.168.1.1') ?? 0;
    expect(inSubnet(gw, pc.ip, 30)).toBe(false);
    expect(inSubnet(gw, pc.ip, 24)).toBe(true);
    expect(inSubnet(gw, 0, 0)).toBe(true);
  });
});
