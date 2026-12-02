import { getBundledContent } from '@core/content/bundledContent';
import { PlaceholderScene } from '@game/PlaceholderScene';
import { ContentErrorScreen } from '@ui/ContentErrorScreen';
import { ContentDebugPanel } from '@ui/debug/ContentDebugPanel';
import { BuildInfo } from '@ui/hud/BuildInfo';

/** Ponto de composição: o único lugar que junta /game e /ui. */
export function App() {
  const result = getBundledContent();
  if (!result.ok) {
    return <ContentErrorScreen issues={result.issues} />;
  }

  return (
    <div className="app">
      <PlaceholderScene />
      <BuildInfo />
      {import.meta.env.DEV && <ContentDebugPanel content={result.content} />}
    </div>
  );
}
