import { describe, expect, it } from 'vitest';
import { getBundledContent } from './content/bundledContent';
import type { GameContent } from './content/validateContent';
import type { Mission } from './content/schemas';
import {
  completeMission,
  computeReward,
  emptyProgress,
  conceptTeacher,
  learnedConcepts,
  seenConcepts,
  missionStatus,
  nextRank,
  progressToNextRank,
  rankForXp,
  totalXp,
  type Progress,
} from './progression';

function content(): GameContent {
  const result = getBundledContent();
  if (!result.ok) throw new Error('conteúdo inválido');
  return result.content;
}

function mission(id: string): Mission {
  const found = content().missionsById.get(id);
  if (!found) throw new Error(`missão ${id} não existe`);
  return found;
}

const NOW = new Date('2026-12-02T12:00:00Z');

function completeAll(ids: string[], hintsUsed: number, start = emptyProgress()): Progress {
  let progress = start;
  for (const id of ids) {
    const result = completeMission(content(), progress, id, hintsUsed, NOW);
    if (!result.ok) throw new Error(`não conseguiu concluir ${id}: ${result.reason}`);
    progress = result.progress;
  }
  return progress;
}

const INTERN_PATH = [
  'term-01-demo',
  'term-02-guided',
  'term-03-challenge',
  'py-01-demo',
  'py-02-guided',
  'py-03-challenge',
];

describe('computeReward', () => {
  const balance = () => content().balance;

  it('demo dá XP fixo e ignora dicas', () => {
    const xp = balance().stages.demo.xp;
    expect(computeReward(mission('term-01-demo'), 5, balance())).toEqual({
      base: xp,
      bonus: 0,
      total: xp,
    });
  });

  it.each([
    [0, 18],
    [1, 12],
    [2, 6],
    [3, 0],
    [7, 0],
  ])('chamado de 60 XP com %i dica(s) dá bônus %i e nunca reduz o base', (hints, bonus) => {
    const reward = computeReward(mission('term-03-challenge'), hints, balance());
    expect(reward).toEqual({ base: 60, bonus, total: 60 + bonus });
  });

  it('guiada segue a mesma regra do chamado', () => {
    expect(computeReward(mission('term-02-guided'), 1, balance())).toEqual({
      base: 40,
      bonus: 8,
      total: 48,
    });
  });

  it('respeita o balanceamento passado (nada fixo no código)', () => {
    const custom = structuredClone(balance());
    custom.stages.challenge = { bonusRatio: 0.5, hintsToLoseBonus: 2 };
    expect(computeReward(mission('term-03-challenge'), 1, custom).bonus).toBe(15);
  });
});

describe('cargos', () => {
  it('calcula cargo atual, próximo e progresso até ele', () => {
    const ranks = content().ranks;
    expect(rankForXp(0, ranks).id).toBe('estagiario');
    expect(rankForXp(199, ranks).id).toBe('estagiario');
    expect(rankForXp(200, ranks).id).toBe('junior');
    expect(nextRank(0, ranks)?.id).toBe('junior');
    expect(progressToNextRank(100, ranks)).toBeCloseTo(0.5);
    expect(nextRank(999_999, ranks)).toBeNull();
    expect(progressToNextRank(999_999, ranks)).toBe(1);
  });
});

describe('desbloqueio de missões', () => {
  it('no início só as demos de Estagiário estão disponíveis', () => {
    const available = content()
      .missions.filter((m) => missionStatus(content(), emptyProgress(), m).kind === 'available')
      .map((m) => m.id);
    expect(available.sort()).toEqual(['py-01-demo', 'term-01-demo']);
  });

  it('explica por que a missão está bloqueada', () => {
    const status = missionStatus(content(), emptyProgress(), mission('net-01-demo'));
    expect(status).toEqual({
      kind: 'locked',
      reasons: [
        { type: 'rank', required: content().ranks.find((r) => r.id === 'junior') },
        { type: 'prerequisite', missionId: 'term-03-challenge' },
        { type: 'prerequisite', missionId: 'py-03-challenge' },
      ],
    });
  });

  it('não deixa concluir missão bloqueada nem repetir missão concluída', () => {
    expect(completeMission(content(), emptyProgress(), 'term-02-guided', 0, NOW)).toEqual({
      ok: false,
      reason: 'locked',
    });
    const progress = completeAll(['term-01-demo'], 0);
    expect(completeMission(content(), progress, 'term-01-demo', 0, NOW)).toEqual({
      ok: false,
      reason: 'already_completed',
    });
    expect(completeMission(content(), progress, 'nao-existe', 0, NOW)).toEqual({
      ok: false,
      reason: 'unknown_mission',
    });
  });

  it('registra XP, dicas e data da conclusão', () => {
    const progress = completeAll(['term-01-demo', 'term-02-guided'], 2);
    expect(progress.completed['term-02-guided']).toEqual({
      xp: 44,
      hintsUsed: 2,
      completedAt: NOW.toISOString(),
    });
    expect(progress.completed['term-01-demo']?.hintsUsed).toBe(0);
  });
});

describe('balanceamento da Fase 1', () => {
  it('as 6 missões de Estagiário promovem a Júnior MESMO usando todas as dicas', () => {
    const progress = completeAll(INTERN_PATH, 99);
    expect(rankForXp(totalXp(progress), content().ranks).id).toBe('junior');
  });

  it('a promoção é anunciada uma única vez no caminho de Estagiário', () => {
    for (const hints of [0, 3]) {
      let progress = emptyProgress();
      const promotions: string[] = [];
      for (const id of INTERN_PATH) {
        const result = completeMission(content(), progress, id, hints, NOW);
        if (!result.ok) throw new Error(result.reason);
        if (result.promotedTo) promotions.push(result.promotedTo.id);
        progress = result.progress;
      }
      expect(promotions).toEqual(['junior']);
    }
  });

  it('a trilha de rede só abre depois dos dois chamados de Estagiário', () => {
    // Com bônus máximo, 5 missões já dão XP de Júnior; os pré-requisitos seguram a rede.
    const withoutPython = completeAll(
      INTERN_PATH.filter((id) => id !== 'py-03-challenge'),
      0,
    );
    expect(rankForXp(totalXp(withoutPython), content().ranks).id).toBe('junior');
    expect(missionStatus(content(), withoutPython, mission('net-01-demo'))).toEqual({
      kind: 'locked',
      reasons: [{ type: 'prerequisite', missionId: 'py-03-challenge' }],
    });
    const all = completeAll(['py-03-challenge'], 0, withoutPython);
    expect(missionStatus(content(), all, mission('net-01-demo')).kind).toBe('available');
  });

  it('todas as 9 missões podem ser concluídas em sequência', () => {
    const progress = completeAll(
      [...INTERN_PATH, 'net-01-demo', 'net-02-guided', 'net-03-challenge'],
      0,
    );
    expect(Object.keys(progress.completed)).toHaveLength(9);
  });
});

describe('learnedConcepts', () => {
  it('reúne os conceitos ensinados pelas missões concluídas', () => {
    const learned = learnedConcepts(content(), completeAll(['py-01-demo'], 0));
    expect(learned.has('py.for')).toBe(true);
    expect(learned.has('sh.ls')).toBe(false);
  });
});

describe('seenConcepts / conceptTeacher', () => {
  it('soma aos aprendidos o que as missões abertas estão ensinando', () => {
    const progress = completeAll(['py-01-demo'], 0);
    const seen = seenConcepts(content(), progress, [null, 'term-01-demo']);
    expect(seen.has('py.for')).toBe(true);
    expect(seen.has('sh.ls')).toBe(true);
    expect(seen.has('net.ip')).toBe(false);
  });

  it('todo conceito tem uma missão que o ensina', () => {
    for (const id of content().concepts.keys()) {
      expect(conceptTeacher(content(), id), id).toBeDefined();
    }
  });
});
