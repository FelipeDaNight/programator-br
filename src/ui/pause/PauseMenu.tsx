import { SETTINGS_LIMITS } from '@core/saveSpecs';
import { useGame } from '@state/gameStore';
import { useSettings } from '@state/settingsStore';

const CONTROLS: [string, string][] = [
  ['W A S D', 'Andar'],
  ['Shift', 'Correr'],
  ['Mouse', 'Olhar'],
  ['E', 'Usar o objeto na mira'],
  ['Esc', 'Pausar'],
  ['F3', 'Mostrar FPS'],
];

/** Tela inicial e de pausa: o pointer lock só pode ser pedido a partir de um clique. */
export function PauseMenu() {
  const paused = useGame((s) => s.mode.kind === 'paused');
  const requestPointerLock = useGame((s) => s.requestPointerLock);
  const error = useGame((s) => s.pointerLockError);
  const settings = useSettings((s) => s.settings);
  const setFov = useSettings((s) => s.setFov);
  const setMouseSensitivity = useSettings((s) => s.setMouseSensitivity);
  const resetSettings = useSettings((s) => s.resetSettings);

  if (!paused) return null;

  return (
    <div className="pause-backdrop">
      <div className="pause-menu" role="dialog" aria-labelledby="pause-title">
        <h1 id="pause-title">Plantão de TI</h1>
        <p className="pause-subtitle">Seu primeiro dia na equipe de TI.</p>

        <button
          type="button"
          className="pause-play"
          disabled={!requestPointerLock}
          onClick={() => requestPointerLock?.()}
        >
          {requestPointerLock ? 'Clique para jogar' : 'Carregando...'}
        </button>
        {error && (
          <p className="pause-error" role="alert">
            {error}
          </p>
        )}

        <section>
          <h2>Controles</h2>
          <dl className="pause-controls">
            {CONTROLS.map(([key, action]) => (
              <div key={key}>
                <dt>
                  <kbd>{key}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h2>Configurações</h2>
          <label className="pause-setting">
            <span>Sensibilidade do mouse</span>
            <input
              type="range"
              min={SETTINGS_LIMITS.mouseSensitivity.min}
              max={SETTINGS_LIMITS.mouseSensitivity.max}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) => {
                setMouseSensitivity(Number(e.target.value));
              }}
            />
            <output>{settings.mouseSensitivity.toFixed(1)}</output>
          </label>
          <label className="pause-setting">
            <span>Campo de visão (FOV)</span>
            <input
              type="range"
              min={SETTINGS_LIMITS.fov.min}
              max={SETTINGS_LIMITS.fov.max}
              step={1}
              value={settings.fov}
              onChange={(e) => {
                setFov(Number(e.target.value));
              }}
            />
            <output>{settings.fov}°</output>
          </label>
          <button type="button" className="pause-link" onClick={resetSettings}>
            Restaurar padrões
          </button>
        </section>
      </div>
    </div>
  );
}
