import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { dismissHelp, revealNextHint, revealStepHint, type StallReason } from '@core/missionRun';
import { computeReward, type CompletionResult } from '@core/progression';
import { useManual } from '@state/manualStore';
import type { ReactNode } from 'react';
import { STAGE_LABEL } from '../labels';
import { RichText } from '../RichText';
import { NpcAvatar } from './NpcAvatar';
import type { MissionRun } from './useMissionRun';

/** Quem ensina e dá as dicas na Fase 1. */
const MENTOR_ID = 'rita';

const STALL_TEXT: Record<StallReason, string> = {
  errors: 'Esse passo está teimoso, né? Quer uma dica?',
  time: 'Travou? Sem problema, acontece. Quer uma dica?',
};

export interface DemoControls {
  /** Quantos passos do roteiro já começaram (0 = ainda não começou). */
  shown: number;
  /** Rodando a ação de um passo (ex.: Python executando). */
  busy: boolean;
  next: () => void;
  /** Volta um passo (refaz a demonstração até o passo anterior). */
  back: () => void;
}

/**
 * Painel ao lado da área de trabalho: o chamado, a mentora e o andamento.
 * Muda por estágio: demonstração (roteiro), guiada (um passo por vez) e
 * chamado (só o pedido, dicas que custam bônus e "Entregar chamado").
 */
export function MissionPanel({
  mission,
  content,
  run,
  demo,
  howToCheck,
  onDeliver,
  delivering = false,
  onClose,
  onRestart,
}: {
  mission: Mission;
  content: GameContent;
  run: MissionRun;
  demo?: DemoControls;
  /** Como a guiada confere: "a cada comando" ou "ao executar". */
  howToCheck: string;
  onDeliver?: (() => void) | undefined;
  delivering?: boolean;
  onClose: () => void;
  onRestart: () => void;
}) {
  const requester = content.npcs.get(mission.requester);
  const mentor = content.npcs.get(MENTOR_ID);
  const { progress, stall, completion } = run;
  const showManual = useManual((s) => s.show);

  return (
    <aside className="mission-panel" aria-label="Chamado">
      <header className="mission-head">
        <small>{STAGE_LABEL[mission.stage]}</small>
        <h2>{mission.title}</h2>
        {!completion && (
          <div className="mission-actions">
            <button type="button" onClick={onRestart} title="Começa de novo, do estado inicial">
              Recomeçar
            </button>
            <button type="button" onClick={onClose} title="Fecha o chamado (o andamento se perde)">
              Abandonar
            </button>
          </div>
        )}
      </header>

      <div className="mission-scroll">
        {completion ? (
          <CompletionCard
            mission={mission}
            completion={completion}
            mentor={mentor}
            onClose={onClose}
          />
        ) : (
          <>
            {mission.stage !== 'guided' && (
              <Balloon npc={requester} name={requester?.name}>
                <p className="mission-summary">{mission.ticket.summary}</p>
                <RichText text={mission.ticket.body} />
              </Balloon>
            )}

            {mission.stage === 'demo' && demo && (
              <DemoScript mission={mission} content={content} demo={demo} onFinish={run.finish} />
            )}

            {mission.stage === 'guided' && (
              <GuidedSteps
                mission={mission}
                content={content}
                run={run}
                howToCheck={howToCheck}
                mentorName={mentor?.name}
              />
            )}

            {mission.stage === 'challenge' && (
              <ChallengeBox
                mission={mission}
                run={run}
                onDeliver={onDeliver}
                delivering={delivering}
              />
            )}

            {progress.feedback.length > 0 && (
              <div className="mission-feedback" role="alert">
                {progress.feedback.map(({ message, concept }, i) => (
                  <p key={i}>
                    <RichText text={message} />
                    {concept && content.concepts.has(concept) && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="mission-link"
                          onClick={() => {
                            showManual(concept);
                          }}
                        >
                          📖 Ver no manual
                        </button>
                      </>
                    )}
                  </p>
                ))}
              </div>
            )}

            {stall && (
              <Balloon npc={mentor} name={mentor?.name} tone="help">
                <p>{STALL_TEXT[stall]}</p>
                <div className="mission-buttons">
                  <button
                    type="button"
                    className="mission-primary"
                    onClick={() =>
                      run.update(
                        mission.stage === 'challenge'
                          ? (p) => revealNextHint(p, mission.hints.length)
                          : revealStepHint,
                      )
                    }
                  >
                    Ver dica
                  </button>
                  <button type="button" onClick={() => run.update(dismissHelp)}>
                    Agora não
                  </button>
                </div>
              </Balloon>
            )}

            {mission.stage !== 'demo' && (
              <XpLine {...computeReward(mission, progress.hintsUsed, content.balance)} />
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function Balloon({
  npc,
  name,
  tone = 'say',
  children,
}: {
  npc: Parameters<typeof NpcAvatar>[0]['npc'];
  name: string | undefined;
  tone?: 'say' | 'help';
  children: ReactNode;
}) {
  return (
    <div className={`balloon balloon--${tone}`}>
      <NpcAvatar npc={npc} size={36} />
      <div className="balloon-body">
        {name && <strong>{name}</strong>}
        {children}
      </div>
    </div>
  );
}

function DemoScript({
  mission,
  content,
  demo,
  onFinish,
}: {
  mission: Extract<Mission, { stage: 'demo' }>;
  content: GameContent;
  demo: DemoControls;
  onFinish: (hintsUsed: number) => void;
}) {
  const speaker = content.npcs.get(mission.requester);
  const total = mission.script.length;
  const step = demo.shown > 0 ? mission.script[demo.shown - 1] : undefined;
  const last = demo.shown >= total;

  return (
    <section className="mission-demo">
      {step ? (
        <Balloon npc={speaker} name={speaker?.name}>
          <small className="mission-counter">
            {demo.shown} de {total}
          </small>
          <RichText text={step.say} />
        </Balloon>
      ) : (
        <p className="mission-tip">Só acompanhe: a demonstração não tem erro nem pressa.</p>
      )}
      <div className="mission-buttons">
        {demo.shown > 1 && (
          <button type="button" onClick={demo.back} disabled={demo.busy}>
            ◀ Voltar
          </button>
        )}
        {last ? (
          <button
            type="button"
            className="mission-primary"
            onClick={() => {
              onFinish(0);
            }}
          >
            Concluir (+{content.balance.stages.demo.xp} XP)
          </button>
        ) : (
          <button
            type="button"
            className="mission-primary"
            onClick={demo.next}
            disabled={demo.busy}
            autoFocus
          >
            {demo.shown === 0 ? 'Começar' : 'Próximo ▶'}
          </button>
        )}
      </div>
    </section>
  );
}

function GuidedSteps({
  mission,
  content,
  run,
  howToCheck,
  mentorName,
}: {
  mission: Extract<Mission, { stage: 'guided' }>;
  content: GameContent;
  run: MissionRun;
  howToCheck: string;
  mentorName: string | undefined;
}) {
  const { progress } = run;
  const mentor = content.npcs.get(MENTOR_ID);
  const total = mission.steps.length;
  const current = mission.steps[progress.current];
  const hintOpen = progress.revealed.includes(progress.current);

  return (
    <section className="mission-guided">
      <Balloon npc={mentor} name={mentorName}>
        <p className="mission-summary">{mission.ticket.summary}</p>
        <RichText text={mission.ticket.body} />
        {mission.lesson && (
          <p className="mission-lesson">
            <RichText text={mission.lesson} />
          </p>
        )}
      </Balloon>

      <ol className="mission-steps">
        {mission.steps.slice(0, progress.current).map((step) => (
          <li key={step.id} className="mission-step mission-step--done">
            <span aria-hidden>✓</span> <RichText text={step.instruction} />
          </li>
        ))}
        {current && (
          <li className="mission-step mission-step--current">
            <small className="mission-counter">
              Passo {progress.current + 1} de {total}
            </small>
            <RichText text={current.instruction} />
            {hintOpen && (
              <p className="mission-hint">
                💡 <RichText text={current.hint} />
              </p>
            )}
          </li>
        )}
      </ol>

      <p className="mission-tip">{howToCheck}</p>
      {!hintOpen && (
        <button type="button" className="mission-link" onClick={() => run.update(revealStepHint)}>
          Ver dica deste passo
        </button>
      )}
    </section>
  );
}

function ChallengeBox({
  mission,
  run,
  onDeliver,
  delivering,
}: {
  mission: Extract<Mission, { stage: 'challenge' }>;
  run: MissionRun;
  onDeliver?: (() => void) | undefined;
  delivering: boolean;
}) {
  const { progress } = run;
  const remaining = mission.hints.length - progress.revealed.length;

  return (
    <section className="mission-challenge">
      <p className="mission-tip">
        Resolva do seu jeito e clique em <strong>Entregar chamado</strong> quando terminar.
      </p>
      {progress.revealed.length > 0 && (
        <ol className="mission-hints">
          {progress.revealed.map((i) => (
            <li key={i} className="mission-hint">
              💡 <RichText text={mission.hints[i] ?? ''} />
            </li>
          ))}
        </ol>
      )}
      <div className="mission-buttons">
        <button
          type="button"
          className="mission-primary"
          onClick={onDeliver}
          disabled={delivering || !onDeliver}
        >
          {delivering ? 'Conferindo…' : 'Entregar chamado'}
        </button>
        {remaining > 0 && (
          <button
            type="button"
            onClick={() => run.update((p) => revealNextHint(p, mission.hints.length))}
          >
            Pedir dica ({remaining})
          </button>
        )}
      </div>
    </section>
  );
}

function XpLine({ base, bonus }: { base: number; bonus: number }) {
  return (
    <p className="mission-xp">
      Vale {base} XP + bônus de {bonus} XP <small>(cada dica diminui o bônus)</small>
    </p>
  );
}

function CompletionCard({
  mission,
  completion,
  mentor,
  onClose,
}: {
  mission: Mission;
  completion: CompletionResult;
  mentor: Parameters<typeof NpcAvatar>[0]['npc'];
  onClose: () => void;
}) {
  return (
    <section className="mission-complete" role="status">
      <h3>{mission.stage === 'demo' ? 'Demonstração concluída!' : 'Chamado resolvido!'}</h3>
      {completion.ok ? (
        <>
          <p className="mission-complete-xp">+{completion.reward.total} XP</p>
          {completion.reward.bonus > 0 && (
            <p>
              {completion.reward.base} XP + {completion.reward.bonus} XP de bônus
            </p>
          )}
          {completion.promotedTo && (
            <>
              <p className="mission-promotion">
                🎉 Você foi promovido a <strong>{completion.promotedTo.title}</strong>!
              </p>
              {completion.promotedTo.promotion && (
                <Balloon npc={mentor} name={mentor?.name}>
                  <RichText text={completion.promotedTo.promotion} />
                </Balloon>
              )}
            </>
          )}
        </>
      ) : (
        <p>Você já tinha concluído este chamado: desta vez não tem XP novo, só treino.</p>
      )}
      <button type="button" className="mission-primary" onClick={onClose} autoFocus>
        Fechar chamado
      </button>
    </section>
  );
}
