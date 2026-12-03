import type { ReactNode } from 'react';

/** Moldura das telas focadas: título, extras à direita e o botão "Sair" sempre visível. */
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
  return (
    <div className="focus-frame">
      <header className="focus-bar">
        <strong className="focus-title">{title}</strong>
        <div className="focus-status">{status}</div>
        <button type="button" className="focus-exit" onClick={onExit}>
          Sair <kbd>{exitShortcut}</kbd>
        </button>
      </header>
      <div className="focus-body">{children}</div>
    </div>
  );
}
