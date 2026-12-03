import type { Mission } from '@core/content/schemas';
import type { GameContent } from '@core/content/validateContent';
import { isRunComplete, startRun, stallReason, tick, type RunProgress } from '@core/missionRun';
import type { CompletionResult } from '@core/progression';
import { progressStore } from '@state/progressStore';
import { useEffect, useRef, useState } from 'react';
import { playSound } from '../audio/sounds';

const TICK_MS = 1000;

/**
 * Andamento da missão aberta: progresso (regras em @core/missionRun), relógio
 * de "parado" (só conta com a aba visível e a tela à vista) e conclusão (XP).
 */
export function useMissionRun(mission: Mission, content: GameContent, active: boolean) {
  const [progress, setProgress] = useState<RunProgress>(startRun);
  /** Cópia síncrona: conferências assíncronas (Python) partem sempre do valor atual. */
  const ref = useRef(progress);
  const [completion, setCompletion] = useState<CompletionResult | null>(null);

  const finish = (hintsUsed: number) => {
    if (completion) return;
    const result = progressStore.getState().completeMission(content, mission.id, hintsUsed);
    setCompletion(result);
    playSound(result.ok && result.promotedTo ? 'promotion' : 'success');
  };

  /** Aplica uma regra ao progresso; conclui a missão se ela terminou. */
  const update = (rule: (p: RunProgress) => RunProgress): RunProgress => {
    const previous = ref.current;
    const next = rule(previous);
    ref.current = next;
    setProgress(next);
    if (next.feedback !== previous.feedback && next.feedback.length > 0) playSound('error');
    if (mission.stage !== 'demo' && isRunComplete(mission, next)) finish(next.hintsUsed);
    return next;
  };

  const done = completion !== null;
  useEffect(() => {
    if (!active || done || mission.stage === 'demo') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const next = tick(ref.current, TICK_MS);
      ref.current = next;
      setProgress(next);
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [active, done, mission.stage]);

  return {
    progress,
    update,
    stall: done ? null : stallReason(mission, progress, content.balance),
    completion,
    finish,
  };
}

export type MissionRun = ReturnType<typeof useMissionRun>;
