import { useGame } from '@state/gameStore';
import { useEffect } from 'react';

const NOTICE_MS = 2800;

/** Mira, prompt "[E] ..." e avisos temporários, visíveis durante a exploração. */
export function WorldHud() {
  const exploring = useGame((s) => s.mode.kind === 'exploring');
  const target = useGame((s) => s.target);
  const notice = useGame((s) => s.notice);
  const clearNotice = useGame((s) => s.clearNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      clearNotice(notice.id);
    }, NOTICE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice, clearNotice]);

  if (!exploring) return null;

  return (
    <>
      <div className={`crosshair${target ? ' crosshair--active' : ''}`} aria-hidden="true" />
      {target && (
        <div className="interact-prompt" role="status">
          <kbd>E</kbd> {target.label}
        </div>
      )}
      {notice && (
        <div key={notice.id} className="notice" role="status">
          {notice.text}
        </div>
      )}
    </>
  );
}
