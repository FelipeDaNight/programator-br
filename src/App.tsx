import { getBundledContent } from '@core/content/bundledContent';
import { useGame } from '@state/gameStore';
import { ContentErrorScreen } from '@ui/ContentErrorScreen';
import { ContentDebugPanel } from '@ui/debug/ContentDebugPanel';
import { BuildInfo } from '@ui/hud/BuildInfo';
import { WorldHud } from '@ui/hud/WorldHud';
import { PauseMenu } from '@ui/pause/PauseMenu';
import { lazy, Suspense } from 'react';

/** A cena 3D (three.js + Rapier/WASM) é o maior pedaço do bundle: carrega sob demanda. */
const World = lazy(async () => ({ default: (await import('@game/World')).World }));

/** Ponto de composição: o único lugar que junta /game e /ui. */
export function App() {
  const paused = useGame((s) => s.mode.kind === 'paused');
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
      {import.meta.env.DEV && paused && <ContentDebugPanel content={result.content} />}
    </div>
  );
}
