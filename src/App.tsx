import { PlaceholderScene } from '@game/PlaceholderScene';
import { BuildInfo } from '@ui/hud/BuildInfo';

/** Ponto de composição: o único lugar que junta /game e /ui. */
export function App() {
  return (
    <div className="app">
      <PlaceholderScene />
      <BuildInfo />
    </div>
  );
}
