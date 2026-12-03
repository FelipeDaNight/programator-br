import type { Balance, Mission } from './content/schemas';
import type { ValidatorResult } from './validators/types';

/** Aviso de uma conferência que falhou, com o conceito para "Ver no manual". */
export interface Feedback {
  message: string;
  concept?: string;
}

const toFeedback = (result: ValidatorResult): Feedback =>
  result.concept
    ? { message: result.message, concept: result.concept }
    : { message: result.message };

/**
 * Andamento de uma missão aberta (prática guiada ou chamado), sem React.
 * A UI roda os validadores e chama estas funções com o resultado.
 *
 * - Guiada: `current` é o passo atual (igual a `steps.length` = concluída).
 * - Chamado: `current` vira 1 quando todos os validadores passam na entrega.
 * - `errors` conta tentativas erradas no passo atual (zera ao avançar).
 * - `idleMs` conta o tempo com a aba visível sem progresso (zera ao avançar).
 * Os dois alimentam a oferta de ajuda da mentora (limiares em balance.json).
 */
export interface RunProgress {
  current: number;
  errors: number;
  idleMs: number;
  /** Dicas abertas (cada uma conta uma vez para o bônus de XP). */
  hintsUsed: number;
  /** Guiada: passos com a dica aberta. Chamado: quantas dicas foram abertas, em ordem. */
  revealed: readonly number[];
  /** Avisos da última conferência que falhou (vazio = nada a mostrar). */
  feedback: readonly Feedback[];
  /** O jogador fechou a oferta de ajuda (volta a aparecer no próximo passo). */
  helpDismissed: boolean;
}

export const startRun = (): RunProgress => ({
  current: 0,
  errors: 0,
  idleMs: 0,
  hintsUsed: 0,
  revealed: [],
  feedback: [],
  helpDismissed: false,
});

/** Total de "alvos" da missão: passos (guiada) ou 1 (chamado). Demonstração: 0. */
export function targetCount(mission: Mission): number {
  if (mission.stage === 'guided') return mission.steps.length;
  return mission.stage === 'challenge' ? 1 : 0;
}

export const isRunComplete = (mission: Mission, progress: RunProgress): boolean =>
  progress.current >= targetCount(mission);

const advanced = (progress: RunProgress, current: number): RunProgress => ({
  ...progress,
  current,
  errors: 0,
  idleMs: 0,
  feedback: [],
  helpDismissed: false,
});

export interface GuidedCheck {
  /**
   * Resultado de cada passo a partir do atual, em ordem, parando no primeiro
   * que falha (um comando pode cumprir mais de um passo de uma vez).
   */
  results: readonly ValidatorResult[];
  /**
   * A ação do jogador foi uma tentativa que deveria ter resolvido o passo?
   * Terminal: o comando deu erro. Python: toda execução é uma tentativa.
   */
  attempt: boolean;
}

/**
 * Registra uma conferência da prática guiada.
 * - Passos que passaram avançam o `current`.
 * - Falha por erro comum mostra a mensagem dele e conta como erro.
 * - Tentativa que não avançou mostra a mensagem do validador e conta como erro.
 * - Um comando qualquer que não avançou (ex.: `ls`) não conta nem mostra nada:
 *   explorar não é errar.
 */
export function recordGuidedCheck(progress: RunProgress, check: GuidedCheck): RunProgress {
  const passed = check.results.findIndex((r) => !r.passed);
  const passedCount = passed === -1 ? check.results.length : passed;
  const failure = passed === -1 ? undefined : check.results[passed];

  if (passedCount > 0) {
    const next = advanced(progress, progress.current + passedCount);
    return failure?.mistake ? { ...next, feedback: [toFeedback(failure)] } : next;
  }
  if (failure && (failure.mistake || check.attempt)) {
    return { ...progress, errors: progress.errors + 1, feedback: [toFeedback(failure)] };
  }
  return progress;
}

/**
 * Registra a entrega de um chamado. Passou tudo: concluído. Senão, mostra os
 * motivos (as mensagens do conteúdo, que não entregam a resposta) e conta um erro.
 */
export function recordChallengeCheck(
  progress: RunProgress,
  results: readonly ValidatorResult[],
): RunProgress {
  const failed = results.filter((r) => !r.passed);
  if (failed.length === 0) return advanced(progress, 1);
  // Uma mensagem por aviso, mesmo que dois validadores repitam o texto.
  const byMessage = new Map(failed.map((r) => [r.message, toFeedback(r)]));
  return { ...progress, errors: progress.errors + 1, feedback: [...byMessage.values()] };
}

/** Abre a dica do passo atual (guiada). Abrir de novo a mesma não conta. */
export function revealStepHint(progress: RunProgress): RunProgress {
  if (progress.revealed.includes(progress.current)) return progress;
  return {
    ...progress,
    hintsUsed: progress.hintsUsed + 1,
    revealed: [...progress.revealed, progress.current],
    helpDismissed: true,
  };
}

/** Abre a próxima dica do chamado (em ordem). Sem mais dicas, nada muda. */
export function revealNextHint(progress: RunProgress, available: number): RunProgress {
  const next = progress.revealed.length;
  if (next >= available) return progress;
  return {
    ...progress,
    hintsUsed: progress.hintsUsed + 1,
    revealed: [...progress.revealed, next],
    helpDismissed: true,
  };
}

/** Tempo passando com a aba visível. */
export const tick = (progress: RunProgress, ms: number): RunProgress => ({
  ...progress,
  idleMs: progress.idleMs + ms,
});

export const dismissHelp = (progress: RunProgress): RunProgress => ({
  ...progress,
  helpDismissed: true,
});

export type StallReason = 'errors' | 'time';

/**
 * A mentora deve oferecer ajuda? Por erros repetidos no mesmo passo ou por
 * tempo parado. Não oferece se o jogador recusou, se já abriu a dica deste
 * passo (guiada) ou todas as dicas (chamado), nem com a missão concluída.
 */
export function stallReason(
  mission: Mission,
  progress: RunProgress,
  balance: Balance,
): StallReason | null {
  if (progress.helpDismissed || isRunComplete(mission, progress)) return null;
  if (mission.stage === 'guided' && progress.revealed.includes(progress.current)) return null;
  if (mission.stage === 'challenge' && progress.revealed.length >= mission.hints.length) {
    return null;
  }
  if (progress.errors >= balance.stall.errorsOnSameStep) return 'errors';
  if (progress.idleMs >= balance.stall.secondsWithoutProgress * 1000) return 'time';
  return null;
}
