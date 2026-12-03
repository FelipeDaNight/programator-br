import type { Shortcut } from '@core/saveSpecs';
import {
  formatShortcut,
  isModifierOnly,
  shortcutFromEvent,
  shortcutProblem,
} from '@core/shortcuts';
import { useEffect, useState } from 'react';

/**
 * Troca de atalho: "Alterar" → aperte a combinação nova (Esc cancela).
 * Combinações que seriam digitadas ou que o navegador não deixa usar são recusadas.
 */
export function ShortcutSetting({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Shortcut;
  onChange: (shortcut: Shortcut) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey) {
        setRecording(false);
        setProblem(null);
        return;
      }
      if (isModifierOnly(event.code)) return;
      const shortcut = shortcutFromEvent(event);
      const why = shortcutProblem(shortcut);
      if (why) {
        setProblem(why);
        return;
      }
      onChange(shortcut);
      setRecording(false);
      setProblem(null);
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [recording, onChange]);

  return (
    <div className="pause-setting pause-shortcut">
      <span>{label}</span>
      <kbd>{recording ? 'Aperte a combinação…' : formatShortcut(value)}</kbd>
      <button
        type="button"
        className="pause-link"
        onClick={() => {
          setRecording(!recording);
          setProblem(null);
        }}
      >
        {recording ? 'Cancelar' : 'Alterar'}
      </button>
      {problem && (
        <p className="pause-error" role="alert">
          {problem}
        </p>
      )}
      {recording && !problem && <small>Use Alt ou Ctrl junto com uma tecla. Esc cancela.</small>}
    </div>
  );
}
