import { rankForXp, totalXp } from '@core/progression';
import { useMissions } from '@state/missionStore';
import { useProgress } from '@state/progressStore';
import { useState } from 'react';
import { FocusFrame } from '../focus/FocusFrame';
import type { FocusViewProps } from '../focus/types';
import { MissionView } from '../mission/MissionView';
import { PythonApp } from './PythonApp';
import { TerminalApp } from './TerminalApp';
import { TicketsApp } from './TicketsApp';

type AppId = 'mission' | 'tickets' | 'terminal' | 'python';

const MISSION_APP = {
  id: 'mission',
  label: 'Chamado aberto',
  icon: '!',
  hint: 'O chamado em andamento',
} as const;

const APPS: readonly { id: AppId; label: string; icon: string; hint: string }[] = [
  { id: 'tickets', label: 'Chamados', icon: '📋', hint: 'Pedidos da equipe' },
  { id: 'terminal', label: 'Terminal', icon: '>_', hint: 'Terminal livre' },
  { id: 'python', label: 'Python', icon: 'Py', hint: 'Python livre' },
];

/**
 * Área de trabalho do seu computador: chamado aberto, Chamados, Terminal e Python.
 * Os apps abertos ficam montados (escondidos) ao trocar de app ou sair.
 */
export function DesktopView({ content, active, onExit, exitShortcut }: FocusViewProps) {
  const [current, setCurrent] = useState<AppId>('tickets');
  const [opened, setOpened] = useState<ReadonlySet<AppId>>(() => new Set(['tickets']));
  const progress = useProgress((s) => s.progress);
  const xp = totalXp(progress);
  const rank = rankForXp(xp, content.ranks);
  const openMission = useMissions((s) => s.open.workstation);
  // Sem chamado aberto, o app do chamado não existe: volta para a lista.
  const shown: AppId = current === 'mission' && !openMission ? 'tickets' : current;
  const apps = openMission ? [MISSION_APP, ...APPS] : APPS;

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
          {apps.map((app) => (
            <button
              key={app.id}
              type="button"
              className="desktop-app"
              aria-current={app.id === shown ? 'page' : undefined}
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
          {openMission && (
            <section hidden={shown !== 'mission'} className="desktop-pane">
              <MissionView
                station="workstation"
                content={content}
                active={active && shown === 'mission'}
              />
            </section>
          )}
          {opened.has('tickets') && (
            <section hidden={shown !== 'tickets'} className="desktop-pane">
              <TicketsApp
                content={content}
                onOpened={(station) => {
                  if (station === 'workstation') open('mission');
                }}
              />
            </section>
          )}
          {opened.has('terminal') && (
            <section hidden={shown !== 'terminal'} className="desktop-pane">
              <TerminalApp content={content} active={active && shown === 'terminal'} />
            </section>
          )}
          {opened.has('python') && (
            <section hidden={shown !== 'python'} className="desktop-pane">
              <PythonApp content={content} active={active && shown === 'python'} />
            </section>
          )}
        </main>
      </div>
    </FocusFrame>
  );
}
