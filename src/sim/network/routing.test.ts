import { describe, expect, it } from 'vitest';
import { office } from './fixtures';
import { parseIp } from './ipv4';
import { ping } from './routing';

const ip = (text: string) => parseIp(text) ?? 0;

describe('ping (ida e volta)', () => {
  it('sem endereço: não há rede', () => {
    expect(ping(office(), 'pc', ip('192.168.1.20'))).toMatchObject({
      ok: false,
      direction: 'out',
      reason: 'no_address',
    });
  });

  it('mesma rede funciona; outra rede precisa de gateway', () => {
    const net = office({ address: '192.168.1.10/24' });
    expect(ping(net, 'pc', ip('192.168.1.20'))).toMatchObject({ ok: true, ttl: 64, hops: 1 });
    expect(ping(net, 'pc', ip('10.0.0.10'))).toMatchObject({ ok: false, reason: 'no_route' });
  });

  it('com gateway, atravessa o roteador (TTL cai 1)', () => {
    const net = office({ address: '192.168.1.10/24', gateway: '192.168.1.1' });
    expect(ping(net, 'pc', ip('10.0.0.10'))).toMatchObject({ ok: true, ttl: 63, hops: 2 });
    expect(ping(net, 'pc', ip('10.0.0.1'))).toMatchObject({ ok: true, ttl: 64 });
  });

  it('máscara /30: o .20 e o gateway ficam "em outra rede"', () => {
    const net = office({ address: '192.168.1.70/30', gateway: '192.168.1.1' });
    expect(ping(net, 'pc', ip('192.168.1.20'))).toMatchObject({
      ok: false,
      reason: 'gateway_off_link',
    });
  });

  it('/32 (esqueceu a máscara): nada fica na rede local', () => {
    const net = office({ address: '192.168.1.10/32' });
    expect(ping(net, 'pc', ip('192.168.1.20'))).toMatchObject({ ok: false, reason: 'no_route' });
  });

  it('ninguém com aquele IP na rede: Destination Host Unreachable', () => {
    const net = office({ address: '192.168.1.10/24', gateway: '192.168.1.254' });
    expect(ping(net, 'pc', ip('192.168.1.99'))).toMatchObject({
      ok: false,
      reason: 'host_unreachable',
      viaGateway: false,
    });
    expect(ping(net, 'pc', ip('10.0.0.10'))).toMatchObject({
      ok: false,
      reason: 'host_unreachable',
      viaGateway: true,
    });
  });

  it('o pacote chega, mas a resposta não volta', () => {
    // IP de outra rede no mesmo switch: o servidor recebe (ARP), mas não sabe responder.
    const net = office({ address: '172.16.0.5/16', gateway: '172.16.0.1' });
    const lan = office({ address: '192.168.1.10/16' });
    expect(ping(lan, 'pc', ip('192.168.1.20'))).toMatchObject({ ok: true });
    expect(ping(net, 'pc', ip('192.168.1.20'))).toMatchObject({ ok: false });
    const oddMask = office({ address: '192.168.2.10/16', gateway: '192.168.1.1' });
    expect(ping(oddMask, 'pc', ip('10.0.0.10'))).toMatchObject({
      ok: false,
      direction: 'back',
    });
  });

  it('o próprio IP e o loopback respondem', () => {
    const net = office({ address: '192.168.1.10/24' });
    expect(ping(net, 'pc', ip('192.168.1.10'))).toMatchObject({ ok: true, hops: 0 });
    expect(ping(net, 'pc', ip('127.0.0.1'))).toMatchObject({ ok: true });
  });
});
