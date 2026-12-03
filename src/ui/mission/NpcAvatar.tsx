import type { Npc } from '@core/content/schemas';

/** Retrato 2D da Fase 1: iniciais sobre a cor do personagem. */
export function NpcAvatar({ npc, size = 40 }: { npc: Npc | undefined; size?: number }) {
  return (
    <span
      className="npc-avatar"
      style={{
        background: npc?.avatar.color ?? '#475569',
        width: size,
        height: size,
        fontSize: size * 0.38,
      }}
      aria-hidden
    >
      {npc?.avatar.initials ?? '?'}
    </span>
  );
}
