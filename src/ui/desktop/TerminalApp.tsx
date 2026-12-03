import type { GameContent } from '@core/content/validateContent';
import { createMissionShell } from '@core/validators/shell';
import { createTerminalSession } from '@sim/terminal';
import { useMemo, useState } from 'react';
import { terminalExplainer } from '../terminal/explain';
import { TerminalView } from '../terminal/TerminalView';

const WELCOME = [
  'Terminal livre: pratique à vontade. Nada aqui conta para os chamados.',
  'Digite `ajuda` para ver os comandos. Tab completa nomes; ↑ e ↓ repetem comandos.',
];

/** Terminal livre da área de trabalho (estado inicial em content/sandbox.json). */
export function TerminalApp({ content, active }: { content: GameContent; active: boolean }) {
  const [resets, setResets] = useState(0);
  const session = useMemo(
    () => {
      const { state, registry } = createMissionShell(content.sandbox.terminal);
      return createTerminalSession(state, registry);
    },
    // `resets` recria a sessão do zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, resets],
  );
  const explain = useMemo(() => terminalExplainer(content), [content]);

  return (
    <div className="desktop-app-body">
      <div className="desktop-toolbar">
        <span>Terminal</span>
        <button
          type="button"
          onClick={() => {
            setResets((n) => n + 1);
          }}
          title="Volta os arquivos ao estado inicial"
        >
          Reiniciar
        </button>
      </div>
      <TerminalView
        key={resets}
        session={session}
        explain={explain}
        welcome={WELCOME}
        active={active}
      />
    </div>
  );
}
