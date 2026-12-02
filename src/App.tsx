import { getBundledContent } from '@core/content/bundledContent';
import { useGame } from '@state/gameStore';
import { ContentErrorScreen } from '@ui/ContentErrorScreen';
import { ContentDebugPanel } from '@ui/debug/ContentDebugPanel';
import { TerminalPlayground } from '@ui/debug/TerminalPlayground';
import { BuildInfo } from '@ui/hud/BuildInfo';
import { WorldHud } from '@ui/hud/WorldHud';
import { PauseMenu } from '@ui/pause/PauseMenu';
import { lazy, Suspense, useState } from 'react';

/** A cena 3D (three.js + Rapier/WASM) é o maior pedaço do bundle: carrega sob demanda. */
const World = lazy(async () => ({ default: (await import('@game/World')).World }));

/** Ponto de composição: o único lugar que junta /game e /ui. */
export function App() {
  const paused = useGame((s) => s.mode.kind === 'paused');
  const [playgroundOpen, setPlaygroundOpen] = useState(false);
  const result = getBundledContent();
  if (!result.ok) {
    return <ContentErrorScreen issues={result.issues} />;
  }

  return (
    <div className="app">
      <Suspense fallback={null}>
        <World />
      </Suspense>
      <WorldHud />
      <PauseMenu />
      <BuildInfo />
      {import.meta.env.DEV && paused && !playgroundOpen && (
        <ContentDebugPanel
          content={result.content}
          onOpenTerminal={() => {
            setPlaygroundOpen(true);
          }}
        />
      )}
      {import.meta.env.DEV && paused && playgroundOpen && (
        <TerminalPlayground
          content={result.content}
          onClose={() => {
            setPlaygroundOpen(false);
          }}
        />
      )}
    </div>
  );
}
