import { rankForXp, totalXp } from '@core/progression';
import { useProgress } from '@state/progressStore';
import { useState } from 'react';
import { FocusFrame } from '../focus/FocusFrame';
import type { FocusViewProps } from '../focus/types';
import { PythonApp } from './PythonApp';
import { TerminalApp } from './TerminalApp';
import { TicketsApp } from './TicketsApp';

type AppId = 'tickets' | 'terminal' | 'python';

const APPS: readonly { id: AppId; label: string; icon: string; hint: string }[] = [
  { id: 'tickets', label: 'Chamados', icon: '📋', hint: 'Pedidos da equipe' },
  { id: 'terminal', label: 'Terminal', icon: '>_', hint: 'Terminal livre' },
  { id: 'python', label: 'Python', icon: 'Py', hint: 'Python livre' },
];

/**
 * Área de trabalho do seu computador: Chamados, Terminal e Python.
 * Os apps abertos ficam montados (escondidos) ao trocar de app ou sair.
 */
export function DesktopView({ content, active, onExit, exitShortcut }: FocusViewProps) {
  const [current, setCurrent] = useState<AppId>('tickets');
  const [opened, setOpened] = useState<ReadonlySet<AppId>>(() => new Set(['tickets']));
  const progress = useProgress((s) => s.progress);
  const xp = totalXp(progress);
  const rank = rankForXp(xp, content.ranks);

  const open = (id: AppId) => {
    setCurrent(id);
    if (!opened.has(id)) setOpened(new Set([...opened, id]));
  };

  return (
    <FocusFrame
      title="Seu computador"
      status={
        <span>
          {rank.title} · {xp} XP
        </span>
      }
      exitShortcut={exitShortcut}
      onExit={onExit}
    >
      <div className="desktop">
        <nav className="desktop-dock" aria-label="Aplicativos">
          {APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              className="desktop-app"
              aria-current={app.id === current ? 'page' : undefined}
              title={app.hint}
              onClick={() => {
                open(app.id);
              }}
            >
              <span className="desktop-icon" aria-hidden>
                {app.icon}
              </span>
              {app.label}
            </button>
          ))}
        </nav>
        <main className="desktop-window">
          {opened.has('tickets') && (
            <section hidden={current !== 'tickets'} className="desktop-pane">
              <TicketsApp content={content} />
            </section>
          )}
          {opened.has('terminal') && (
            <section hidden={current !== 'terminal'} className="desktop-pane">
              <TerminalApp content={content} active={active && current === 'terminal'} />
            </section>
          )}
          {opened.has('python') && (
            <section hidden={current !== 'python'} className="desktop-pane">
              <PythonApp content={content} active={active && current === 'python'} />
            </section>
          )}
        </main>
      </div>
    </FocusFrame>
  );
}
