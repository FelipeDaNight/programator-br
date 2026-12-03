import { useManual } from '@state/manualStore';
import type { ReactNode } from 'react';

/**
 * Moldura das telas focadas: título, extras à direita, o Manual do Técnico e
 * o botão "Sair" sempre visível.
 */
export function FocusFrame({
  title,
  status,
  exitShortcut,
  onExit,
  children,
}: {
  title: string;
  status?: ReactNode;
  exitShortcut: string;
  onExit: () => void;
  children: ReactNode;
}) {
  const manualOpen = useManual((s) => s.isOpen);
  const toggleManual = useManual((s) => s.toggle);
  return (
    <div className="focus-frame">
      <header className="focus-bar">
        <strong className="focus-title">{title}</strong>
        <div className="focus-status">{status}</div>
        <button
          type="button"
          className="focus-secondary"
          aria-pressed={manualOpen}
          onClick={toggleManual}
          title="O que você já aprendeu"
        >
          📖 Manual
        </button>
        <button type="button" className="focus-exit" onClick={onExit}>
          Sair <kbd>{exitShortcut}</kbd>
        </button>
      </header>
      <div className="focus-body">{children}</div>
    </div>
  );
}
