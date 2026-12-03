import { SETTINGS_LIMITS } from '@core/saveSpecs';
import { formatShortcut } from '@core/shortcuts';
import { useGame } from '@state/gameStore';
import { useSettings } from '@state/settingsStore';
import { playSound } from '../audio/sounds';
import { ShortcutSetting } from './ShortcutSetting';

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
  const setExitFocusShortcut = useSettings((s) => s.setExitFocusShortcut);
  const setVolume = useSettings((s) => s.setVolume);
  const previewVolume = () => {
    playSound('success');
  };
  const controls: [string, string][] = [
    ...CONTROLS.slice(0, 4),
    [formatShortcut(settings.exitFocusShortcut), 'Sair do computador ou do rack'],
    ...CONTROLS.slice(4),
  ];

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
            {controls.map(([key, action]) => (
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
          <label className="pause-setting">
            <span>Volume dos efeitos</span>
            <input
              type="range"
              min={SETTINGS_LIMITS.volume.min}
              max={SETTINGS_LIMITS.volume.max}
              step={0.05}
              value={settings.volume}
              onChange={(e) => {
                setVolume(Number(e.target.value));
              }}
              onPointerUp={previewVolume}
              onKeyUp={previewVolume}
            />
            <output>
              {settings.volume > 0 ? `${Math.round(settings.volume * 100)}%` : 'Mudo'}
            </output>
          </label>
          <ShortcutSetting
            label="Atalho para sair do computador"
            value={settings.exitFocusShortcut}
            onChange={setExitFocusShortcut}
          />
          <button type="button" className="pause-link" onClick={resetSettings}>
            Restaurar padrões
          </button>
        </section>
      </div>
    </div>
  );
}
