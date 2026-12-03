import { createMissionShell } from '@core/validators/shell';
import { createTerminalSession } from '@sim/terminal';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { FocusFrame } from '../focus/FocusFrame';
import type { FocusViewProps } from '../focus/types';
import { NetworkStatus } from '../network/NetworkStatus';
import { terminalExplainer } from '../terminal/explain';
import { TerminalView } from '../terminal/TerminalView';

const WELCOME = [
  'Console do rack: você está no PC da bancada, ligado à rede do escritório.',
  'Modo livre: use `ip addr`, `ip route` e `ping` à vontade. Nada aqui conta para os chamados.',
];

/** Rack de rede: terminal na rede do escritório (content/sandbox.json) e a lista de equipamentos. */
export function RackView({ content, active, onExit, exitShortcut }: FocusViewProps) {
  const [resets, setResets] = useState(0);
  const session = useMemo(
    () => {
      const { state, registry } = createMissionShell(content.sandbox.network);
      return createTerminalSession(state, registry);
    },
    // `resets` recria a rede do zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, resets],
  );
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const explain = useMemo(() => terminalExplainer(content), [content]);

  return (
    <FocusFrame
      title="Rack de rede"
      status={
        <button
          type="button"
          className="focus-secondary"
          onClick={() => {
            setResets((n) => n + 1);
          }}
          title="Volta a rede à configuração inicial"
        >
          Reiniciar rede
        </button>
      }
      exitShortcut={exitShortcut}
      onExit={onExit}
    >
      <div className="rack">
        <TerminalView
          key={resets}
          session={session}
          explain={explain}
          welcome={WELCOME}
          active={active}
        />
        {state.network && (
          <aside className="rack-side">
            <NetworkStatus network={state.network} />
          </aside>
        )}
      </div>
    </FocusFrame>
  );
}
