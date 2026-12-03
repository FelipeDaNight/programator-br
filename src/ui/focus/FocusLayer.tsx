import type { Station } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { isFocusMode } from '@core/gameMachine';
import { matchesShortcut } from '@core/saveSpecs';
import { formatShortcut } from '@core/shortcuts';
import { gameStore, useGame } from '@state/gameStore';
import { settingsStore, useSettings } from '@state/settingsStore';
import { useEffect, useState } from 'react';
import { ManualDrawer } from '../manual/ManualDrawer';
import { FOCUS_VIEWS } from './views';

/**
 * Telas do modo focado por cima da cena 3D.
 * - Aparece quando a câmera chega (`focused`); some ao sair.
 * - Cada estação, depois de aberta uma vez, fica montada e escondida: o
 *   terminal, o código e a rede continuam como o jogador deixou enquanto o
 *   jogo estiver aberto (salvar entre sessões fica para depois).
 * - Atalho de saída (padrão Alt+Q) na fase de captura, antes do Monaco e do
 *   terminal, com preventDefault (no Mac, Option+Q digitaria "œ").
 */
export function FocusLayer({ content }: { content: GameContent }) {
  const mode = useGame((s) => s.mode);
  const exitFocus = useGame((s) => s.exitFocus);
  const shortcut = useSettings((s) => s.settings.exitFocusShortcut);
  const focus = isFocusMode(mode) ? mode.focus : null;

  const [opened, setOpened] = useState<readonly Station[]>([]);
  if (focus && !opened.includes(focus.station)) {
    // Ajuste durante a renderização (padrão do React para estado derivado).
    setOpened([...opened, focus.station]);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { mode } = gameStore.getState();
      if (mode.kind !== 'focused' && mode.kind !== 'entering_focus') return;
      if (!matchesShortcut(event, settingsStore.getState().settings.exitFocusShortcut)) return;
      event.preventDefault();
      event.stopPropagation();
      gameStore.getState().exitFocus();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, []);

  const visibleStation = mode.kind === 'focused' ? mode.focus.station : null;
  const exitShortcut = formatShortcut(shortcut);

  return (
    <>
      {opened.map((station) => {
        const View = FOCUS_VIEWS[station];
        const active = station === visibleStation;
        return (
          <div key={station} className="focus-layer" hidden={!active}>
            <View
              content={content}
              active={active}
              onExit={exitFocus}
              exitShortcut={exitShortcut}
            />
          </div>
        );
      })}
      {visibleStation && <ManualDrawer content={content} />}
    </>
  );
}
