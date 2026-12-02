import { createNetwork, type NetworkInput } from './model';

/** Escritório das missões: PC, servidor de impressão, roteador e servidor de arquivos. */
export function officeInput(pc: { address?: string; gateway?: string } = {}): NetworkInput {
  return {
    hosts: [
      {
        id: 'pc',
        name: 'PC-01',
        kind: 'pc',
        interfaces: [{ name: 'eth0', segment: 'lan', address: pc.address }],
        gateway: pc.gateway,
      },
      {
        id: 'impressao',
        name: 'Servidor de impressão',
        kind: 'server',
        interfaces: [{ name: 'eth0', segment: 'lan', address: '192.168.1.20/24' }],
        gateway: '192.168.1.1',
      },
      {
        id: 'roteador',
        name: 'Roteador',
        kind: 'router',
        interfaces: [
          { name: 'eth0', segment: 'lan', address: '192.168.1.1/24' },
          { name: 'eth1', segment: 'dc', address: '10.0.0.1/24' },
        ],
      },
      {
        id: 'arquivos',
        name: 'Servidor de arquivos',
        kind: 'server',
        interfaces: [{ name: 'eth0', segment: 'dc', address: '10.0.0.10/24' }],
        gateway: '10.0.0.1',
      },
    ],
  };
}

export const office = (pc?: { address?: string; gateway?: string }) =>
  createNetwork(officeInput(pc));
