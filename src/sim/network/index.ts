import { basicCommands, createRegistry } from '../terminal/commands';
import { ip, ping } from './commands';

export { ip, ping } from './commands';
export {
  broadcastOf,
  formatCidr,
  formatIp,
  inSubnet,
  maskOf,
  networkOf,
  parseCidr,
  parseIp,
  subnetOf,
  type Cidr,
} from './ipv4';
export {
  createNetwork,
  getHost,
  getInterface,
  type Host,
  type HostKind,
  type Interface,
  type NetworkInput,
  type NetworkState,
} from './model';
export {
  connectedRoutes,
  decideRoute,
  deliver,
  ping as simulatePing,
  type PingResult,
} from './routing';

/** Comandos do terminal numa missão de rede: os básicos mais `ip` e `ping`. */
export const networkRegistry = createRegistry(...basicCommands, ip, ping);
