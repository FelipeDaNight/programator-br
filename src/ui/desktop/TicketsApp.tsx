import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import {
  missionStatus,
  nextRank,
  progressToNextRank,
  rankForXp,
  totalXp,
  type LockReason,
  type MissionStatus,
} from '@core/progression';
import { useProgress } from '@state/progressStore';
import { useState } from 'react';
import { STAGE_LABEL, TRACK_LABEL, TRACK_ORDER } from '../labels';
import { RichText } from '../RichText';

const STATUS_LABEL: Record<MissionStatus['kind'], string> = {
  available: 'Disponível',
  completed: 'Concluído',
  locked: 'Bloqueado',
};

function lockText(reason: LockReason, content: GameContent): string {
  if (reason.type === 'rank') return `Requer o cargo ${reason.required.title}.`;
  const title = content.missionsById.get(reason.missionId)?.title ?? reason.missionId;
  return `Conclua antes: “${title}”.`;
}

/**
 * Lista de chamados (só leitura nesta versão): status, quem pediu e por que
 * está bloqueado. Abrir e resolver chamados chega com os fluxos de estágio.
 */
export function TicketsApp({ content }: { content: GameContent }) {
  const progress = useProgress((s) => s.progress);
  const xp = totalXp(progress);
  const rank = rankForXp(xp, content.ranks);
  const next = nextRank(xp, content.ranks);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = content.missions.map((mission) => ({
    mission,
    status: missionStatus(content, progress, mission),
  }));
  const selected = rows.find((r) => r.mission.id === selectedId) ?? null;

  return (
    <div className="tickets">
      <div className="tickets-list">
        <div className="tickets-rank">
          <div>
            <strong>{rank.title}</strong> · {xp} XP
          </div>
          {next ? (
            <>
              <progress value={progressToNextRank(xp, content.ranks)} max={1} />
              <small>
                Faltam {next.xpRequired - xp} XP para {next.title}
              </small>
            </>
          ) : (
            <small>Cargo máximo desta fase.</small>
          )}
        </div>

        {TRACK_ORDER.map((track) => {
          const inTrack = rows.filter((r) => r.mission.track === track);
          if (inTrack.length === 0) return null;
          return (
            <section key={track}>
              <h3>{TRACK_LABEL[track]}</h3>
              <ul>
                {inTrack.map(({ mission, status }) => (
                  <li key={mission.id}>
                    <button
                      type="button"
                      className={`ticket ticket--${status.kind}`}
                      aria-pressed={mission.id === selectedId}
                      onClick={() => {
                        setSelectedId(mission.id);
                      }}
                    >
                      <span className="ticket-stage">{STAGE_LABEL[mission.stage]}</span>
                      <span className="ticket-title">{mission.title}</span>
                      <span className={`ticket-badge ticket-badge--${status.kind}`}>
                        {STATUS_LABEL[status.kind]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="tickets-detail">
        {selected ? (
          <TicketDetail mission={selected.mission} status={selected.status} content={content} />
        ) : (
          <div className="tickets-empty">
            <p>Escolha um chamado para ver os detalhes.</p>
            <p>
              Em breve você vai abrir os chamados por aqui. Por enquanto, pratique à vontade no{' '}
              <strong>Terminal</strong> e no <strong>Python</strong>, e no rack de rede do
              escritório.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function TicketDetail({
  mission,
  status,
  content,
}: {
  mission: Mission;
  status: MissionStatus;
  content: GameContent;
}) {
  const requester = content.npcs.get(mission.requester);
  return (
    <article className="ticket-detail">
      <header>
        <small>
          {TRACK_LABEL[mission.track]} · {STAGE_LABEL[mission.stage]}
        </small>
        <h2>{mission.title}</h2>
      </header>
      {requester && (
        <div className="ticket-requester">
          <span
            className="ticket-avatar"
            style={{ background: requester.avatar.color }}
            aria-hidden
          >
            {requester.avatar.initials}
          </span>
          <span>
            <strong>{requester.name}</strong>
            <small>
              {requester.role} · {requester.department}
            </small>
          </span>
        </div>
      )}
      <p className="ticket-summary">{mission.ticket.summary}</p>
      <p>
        <RichText text={mission.ticket.body} />
      </p>
      <footer className={`ticket-state ticket-state--${status.kind}`}>
        {status.kind === 'completed' && <>Concluído: +{status.record.xp} XP.</>}
        {status.kind === 'available' && <>Disponível. Abrir chamados chega na próxima versão.</>}
        {status.kind === 'locked' && (
          <ul>
            {status.reasons.map((reason, i) => (
              <li key={i}>{lockText(reason, content)}</li>
            ))}
          </ul>
        )}
      </footer>
    </article>
  );
}
