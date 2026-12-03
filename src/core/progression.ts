import type { GameContent } from './content/validateContent';
import type { Balance, Mission, Rank } from './content/schemas';

/**
 * Regras de progressão: XP, cargos e desbloqueio de missões.
 * Tudo puro: recebe conteúdo e progresso, devolve valores novos.
 */

export interface CompletedMission {
  xp: number;
  hintsUsed: number;
  /** ISO 8601 */
  completedAt: string;
}

export interface Progress {
  completed: Readonly<Record<string, CompletedMission>>;
}

export const emptyProgress = (): Progress => ({ completed: {} });

// ─── XP ────────────────────────────────────────────────────────────────────

export interface XpReward {
  base: number;
  bonus: number;
  total: number;
}

/**
 * - demo: XP fixo, sem dicas.
 * - guided/challenge: base + bônus; cada dica tira 1/hintsToLoseBonus do bônus.
 *   O XP base nunca é reduzido.
 */
export function computeReward(mission: Mission, hintsUsed: number, balance: Balance): XpReward {
  if (mission.stage === 'demo') {
    const xp = balance.stages.demo.xp;
    return { base: xp, bonus: 0, total: xp };
  }
  const rules = balance.stages[mission.stage];
  const hints = Math.max(0, Math.floor(hintsUsed));
  const remaining = Math.max(0, 1 - hints / rules.hintsToLoseBonus);
  const bonus = Math.round(mission.xp * rules.bonusRatio * remaining);
  return { base: mission.xp, bonus, total: mission.xp + bonus };
}

export function totalXp(progress: Progress): number {
  return Object.values(progress.completed).reduce((sum, c) => sum + c.xp, 0);
}

// ─── Cargos ────────────────────────────────────────────────────────────────

/** Cargo atual para uma quantidade de XP (ranks em ordem crescente). */
export function rankForXp(xp: number, ranks: readonly Rank[]): Rank {
  let current = ranks[0];
  for (const rank of ranks) {
    if (xp >= rank.xpRequired) current = rank;
  }
  if (!current) throw new Error('Lista de cargos vazia');
  return current;
}

export function nextRank(xp: number, ranks: readonly Rank[]): Rank | null {
  return ranks.find((r) => r.xpRequired > xp) ?? null;
}

export function rankIndex(rankId: string, ranks: readonly Rank[]): number {
  return ranks.findIndex((r) => r.id === rankId);
}

/** Fração (0 a 1) do caminho entre o cargo atual e o próximo. 1 se já está no topo. */
export function progressToNextRank(xp: number, ranks: readonly Rank[]): number {
  const current = rankForXp(xp, ranks);
  const next = nextRank(xp, ranks);
  if (!next) return 1;
  return (xp - current.xpRequired) / (next.xpRequired - current.xpRequired);
}

// ─── Missões ───────────────────────────────────────────────────────────────

export type LockReason =
  { type: 'rank'; required: Rank } | { type: 'prerequisite'; missionId: string };

export type MissionStatus =
  | { kind: 'completed'; record: CompletedMission }
  | { kind: 'available' }
  | { kind: 'locked'; reasons: LockReason[] };

export function missionStatus(
  content: GameContent,
  progress: Progress,
  mission: Mission,
): MissionStatus {
  const record = progress.completed[mission.id];
  if (record) return { kind: 'completed', record };

  const reasons: LockReason[] = [];
  const current = rankForXp(totalXp(progress), content.ranks);
  const requiredIndex = rankIndex(mission.minRank, content.ranks);
  const required = content.ranks[requiredIndex];
  if (required && rankIndex(current.id, content.ranks) < requiredIndex) {
    reasons.push({ type: 'rank', required });
  }
  for (const prereq of mission.prerequisites) {
    if (!progress.completed[prereq]) reasons.push({ type: 'prerequisite', missionId: prereq });
  }
  return reasons.length > 0 ? { kind: 'locked', reasons } : { kind: 'available' };
}

/** Conceitos ensinados pelas missões concluídas (alimenta o Manual do Técnico). */
export function learnedConcepts(content: GameContent, progress: Progress): Set<string> {
  const learned = new Set<string>();
  for (const id of Object.keys(progress.completed)) {
    for (const concept of content.missionsById.get(id)?.teaches ?? []) learned.add(concept);
  }
  return learned;
}

/**
 * Conceitos que o Manual do Técnico mostra: os aprendidos nas missões
 * concluídas mais os que as missões abertas agora estão ensinando (o aviso
 * de erro de uma guiada pode linkar a página do que ela ensina).
 */
export function seenConcepts(
  content: GameContent,
  progress: Progress,
  openMissionIds: readonly (string | null)[],
): Set<string> {
  const seen = learnedConcepts(content, progress);
  for (const id of openMissionIds) {
    if (id === null) continue;
    for (const concept of content.missionsById.get(id)?.teaches ?? []) seen.add(concept);
  }
  return seen;
}

/** Primeira missão (por id) que ensina o conceito: "Aprenda em …" no manual. */
export function conceptTeacher(content: GameContent, conceptId: string): Mission | undefined {
  return content.missions.find((m) => m.teaches.includes(conceptId));
}

export type CompletionResult =
  | { ok: true; progress: Progress; reward: XpReward; promotedTo: Rank | null }
  | { ok: false; reason: 'unknown_mission' | 'already_completed' | 'locked' };

export function completeMission(
  content: GameContent,
  progress: Progress,
  missionId: string,
  hintsUsed: number,
  now: Date,
): CompletionResult {
  const mission = content.missionsById.get(missionId);
  if (!mission) return { ok: false, reason: 'unknown_mission' };

  const status = missionStatus(content, progress, mission);
  if (status.kind === 'completed') return { ok: false, reason: 'already_completed' };
  if (status.kind === 'locked') return { ok: false, reason: 'locked' };

  const reward = computeReward(mission, hintsUsed, content.balance);
  const before = rankForXp(totalXp(progress), content.ranks);
  const next: Progress = {
    completed: {
      ...progress.completed,
      [missionId]: {
        xp: reward.total,
        hintsUsed: mission.stage === 'demo' ? 0 : Math.max(0, Math.floor(hintsUsed)),
        completedAt: now.toISOString(),
      },
    },
  };
  const after = rankForXp(totalXp(next), content.ranks);
  return { ok: true, progress: next, reward, promotedTo: after.id !== before.id ? after : null };
}
