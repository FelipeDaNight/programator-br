import { formatCidr, formatIp } from '@sim/network';
import type { ShellNetwork } from '@sim/terminal';

/** Equipamentos da rede, com IPs e gateway (o host da sessão em destaque). */
export function NetworkStatus({ network }: { network: ShellNetwork }) {
  return (
    <section className="network-status">
      <h3>Rede</h3>
      {network.state.hosts.map((host) => (
        <div
          key={host.id}
          className={host.id === network.sessionHost ? 'network-status-here' : undefined}
        >
          <strong>{host.name}</strong>
          {host.id === network.sessionHost && <small> (você está aqui)</small>}
          {host.interfaces.map((iface) => (
            <div key={iface.name}>
              <code>{iface.name}</code>{' '}
              {iface.addresses.length > 0 ? iface.addresses.map(formatCidr).join(', ') : 'sem IP'}{' '}
              <small>[{iface.segment}]</small>
            </div>
          ))}
          {host.gateway !== null && <div>gateway {formatIp(host.gateway)}</div>}
        </div>
      ))}
    </section>
  );
}
