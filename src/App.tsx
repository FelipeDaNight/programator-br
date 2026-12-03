import { getBundledContent } from '@core/content/bundledContent';
import { useGame } from '@state/gameStore';
import { ContentErrorScreen } from '@ui/ContentErrorScreen';
import { ContentDebugPanel } from '@ui/debug/ContentDebugPanel';
import { PythonPlayground } from '@ui/debug/PythonPlayground';
import { FocusLayer } from '@ui/focus/FocusLayer';
import { TerminalPlayground } from '@ui/debug/TerminalPlayground';
import { BuildInfo } from '@ui/hud/BuildInfo';
import { WorldHud } from '@ui/hud/WorldHud';
import { PauseMenu } from '@ui/pause/PauseMenu';
import { SceneErrorBoundary } from '@ui/SceneErrorBoundary';
import { lazy, Suspense, useState } from 'react';

/** A cena 3D (three.js + Rapier/WASM) é o maior pedaço do bundle: carrega sob demanda. */
const World = lazy(async () => ({ default: (await import('@game/World')).World }));

/** Ponto de composição: o único lugar que junta /game e /ui. */
export function App() {
  const paused = useGame((s) => s.mode.kind === 'paused');
  const [playground, setPlayground] = useState<'terminal' | 'python' | null>(null);
  const result = getBundledContent();
  const closePlayground = () => {
    setPlayground(null);
  };
  if (!result.ok) {
    return <ContentErrorScreen issues={result.issues} />;
  }

  return (
    <div className="app">
      <div className="scene" role="region" aria-label="Escritório em 3D">
        <SceneErrorBoundary>
          <Suspense fallback={null}>
            <World />
          </Suspense>
        </SceneErrorBoundary>
      </div>
      <WorldHud />
      <FocusLayer content={result.content} />
      <PauseMenu />
      <BuildInfo />
      {import.meta.env.DEV && paused && playground === null && (
        <ContentDebugPanel
          content={result.content}
          onOpenTerminal={() => {
            setPlayground('terminal');
          }}
          onOpenPython={() => {
            setPlayground('python');
          }}
        />
      )}
      {import.meta.env.DEV && paused && playground === 'terminal' && (
        <TerminalPlayground content={result.content} onClose={closePlayground} />
      )}
      {import.meta.env.DEV && paused && playground === 'python' && (
        <PythonPlayground content={result.content} onClose={closePlayground} />
      )}
    </div>
  );
}
