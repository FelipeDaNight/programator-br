import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import {
  computeReward,
  learnedConcepts,
  missionStatus,
  nextRank,
  progressToNextRank,
  rankForXp,
  totalXp,
  type LockReason,
  type MissionStatus,
} from '@core/progression';
import { useProgress } from '@state/progressStore';
import type { LoadStatus } from '@core/save';
import { useState } from 'react';
import { STAGE_LABEL, TRACK_LABEL, TRACK_ORDER } from '../labels';

const SAVE_STATUS_LABEL: Record<LoadStatus, string> = {
  empty: 'novo',
  loaded: 'carregado',
  migrated: 'migrado',
  corrupt: 'corrompido (backup guardado)',
  from_future: 'de versão mais nova (backup guardado)',
  unavailable: 'indisponível',
};

/**
 * Painel provisório (só em desenvolvimento) para inspecionar o conteúdo
 * e simular a progressão antes de existir a interface do jogo.
 */
export function ContentDebugPanel({
  content,
  onOpenTerminal,
  onOpenPython,
}: {
  content: GameContent;
  onOpenTerminal: () => void;
  onOpenPython: () => void;
}) {
  const progress = useProgress((s) => s.progress);
  const loadStatus = useProgress((s) => s.loadStatus);
  const lastCompletion = useProgress((s) => s.lastCompletion);
  const reset = useProgress((s) => s.reset);
  const [open, setOpen] = useState(true);

  const xp = totalXp(progress);
  const rank = rankForXp(xp, content.ranks);
  const next = nextRank(xp, content.ranks);
  const learned = learnedConcepts(content, progress);

  const tracks = TRACK_ORDER.filter((t) => content.missions.some((m) => m.track === t));
  const stageOrder = { demo: 0, guided: 1, challenge: 2 };

  if (!open) {
    return (
      <button
        type="button"
        className="debug-toggle"
        onClick={() => {
          setOpen(true);
        }}
      >
        Debug
      </button>
    );
  }

  return (
    <aside className="debug-panel" aria-label="Painel de debug">
      <header>
        <strong>Debug: progressão</strong>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
          }}
          aria-label="Fechar painel"
        >
          ×
        </button>
      </header>

      <section className="debug-rank">
        <div>
          <span className="debug-rank-title">{rank.title}</span>
          <span>{xp} XP</span>
        </div>
        <progress value={progressToNextRank(xp, content.ranks)} max={1} />
        <small>
          {next ? `Próximo cargo: ${next.title} (${next.xpRequired} XP)` : 'Cargo máximo'}
        </small>
      </section>

      {lastCompletion && (
        <section className="debug-event" role="status">
          +{lastCompletion.reward.total} XP ({lastCompletion.reward.base} base +{' '}
          {lastCompletion.reward.bonus} bônus)
          {lastCompletion.promotedTo && (
            <strong> · Promovido a {lastCompletion.promotedTo.title}!</strong>
          )}
        </section>
      )}

      {tracks.map((track) => (
        <section key={track}>
          <h3>{TRACK_LABEL[track]}</h3>
          {content.missions
            .filter((m) => m.track === track)
            .sort((a, b) => stageOrder[a.stage] - stageOrder[b.stage])
            .map((mission) => (
              <MissionRow
                key={mission.id}
                content={content}
                mission={mission}
                status={missionStatus(content, progress, mission)}
              />
            ))}
        </section>
      ))}

      <footer>
        <small>
          Conceitos aprendidos: {learned.size}/{content.concepts.size} · Save:{' '}
          {SAVE_STATUS_LABEL[loadStatus]}
        </small>
        <button type="button" onClick={onOpenTerminal}>
          Terminal de teste
        </button>
        <button type="button" onClick={onOpenPython}>
          Python de teste
        </button>
        <button type="button" onClick={reset}>
          Zerar progresso
        </button>
      </footer>
    </aside>
  );
}

function MissionRow({
  content,
  mission,
  status,
}: {
  content: GameContent;
  mission: Mission;
  status: MissionStatus;
}) {
  const completeMission = useProgress((s) => s.completeMission);
  const [hints, setHints] = useState(0);
  const maxHints =
    mission.stage === 'challenge'
      ? mission.hints.length
      : mission.stage === 'guided'
        ? mission.steps.length
        : 0;
  const preview = computeReward(mission, hints, content.balance);
  const requester = content.npcs.get(mission.requester);

  return (
    <div className={`debug-mission debug-mission--${status.kind}`}>
      <div className="debug-mission-head">
        <span className="debug-badge">{STAGE_LABEL[mission.stage]}</span>
        <span className="debug-mission-title">{mission.title}</span>
      </div>
      <small>
        {mission.id} · pedido por {requester?.name ?? mission.requester}
      </small>

      {status.kind === 'completed' && (
        <small className="debug-ok">
          Concluída: {status.record.xp} XP, {status.record.hintsUsed} dica(s)
        </small>
      )}

      {status.kind === 'locked' && (
        <small className="debug-locked">
          Bloqueada: {status.reasons.map(describeLock(content)).join('; ')}
        </small>
      )}

      {status.kind === 'available' && (
        <div className="debug-actions">
          {maxHints > 0 && (
            <label>
              Dicas
              <select
                value={hints}
                onChange={(e) => {
                  setHints(Number(e.target.value));
                }}
              >
                {Array.from({ length: maxHints + 1 }, (_, i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" onClick={() => completeMission(content, mission.id, hints)}>
            Concluir (+{preview.total} XP)
          </button>
        </div>
      )}
    </div>
  );
}

const describeLock = (content: GameContent) => (reason: LockReason) =>
  reason.type === 'rank'
    ? `exige cargo ${reason.required.title}`
    : `conclua "${content.missionsById.get(reason.missionId)?.title ?? reason.missionId}"`;
