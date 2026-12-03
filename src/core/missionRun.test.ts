import { describe, expect, it } from 'vitest';
import { getBundledContent } from './content/bundledContent';
import type { Mission } from './content/schemas';
import {
  dismissHelp,
  isRunComplete,
  recordChallengeCheck,
  recordGuidedCheck,
  revealNextHint,
  revealStepHint,
  stallReason,
  startRun,
  tick,
} from './missionRun';
import { fail, mistake, pass } from './validators/types';

const result = getBundledContent();
if (!result.ok) throw new Error('conteúdo inválido');
const { balance } = result.content;
const missionById = (id: string): Mission => {
  const m = result.content.missionsById.get(id);
  if (!m) throw new Error(id);
  return m;
};
const guided = missionById('term-02-guided'); // 3 passos
const challenge = missionById('term-03-challenge');

describe('prática guiada', () => {
  it('avança um ou mais passos de uma vez e zera erros e tempo', () => {
    let p = { ...startRun(), errors: 1, idleMs: 5000 };
    p = recordGuidedCheck(p, { results: [pass(), pass(), fail('falta listar')], attempt: false });
    expect(p.current).toBe(2);
    expect(p.errors).toBe(0);
    expect(p.idleMs).toBe(0);
    expect(p.feedback).toEqual([]);
    expect(isRunComplete(guided, p)).toBe(false);
    p = recordGuidedCheck(p, { results: [pass()], attempt: false });
    expect(isRunComplete(guided, p)).toBe(true);
  });

  it('explorar (comando sem erro que não resolve) não conta como erro', () => {
    const p = recordGuidedCheck(startRun(), { results: [fail('não existe')], attempt: false });
    expect(p).toEqual(startRun());
  });

  it('tentativa errada mostra o motivo e conta erro', () => {
    const p = recordGuidedCheck(startRun(), {
      results: [fail('não existe', 'sh.mv')],
      attempt: true,
    });
    expect(p.errors).toBe(1);
    expect(p.feedback).toEqual([{ message: 'não existe', concept: 'sh.mv' }]);
  });

  it('erro comum sempre aparece e conta, mesmo num comando que "deu certo"', () => {
    const p = recordGuidedCheck(startRun(), {
      results: [mistake('notas.txt não é log')],
      attempt: false,
    });
    expect(p.errors).toBe(1);
    expect(p.feedback).toEqual([{ message: 'notas.txt não é log' }]);
  });

  it('dica: conta uma vez por passo', () => {
    let p = revealStepHint(startRun());
    p = revealStepHint(p);
    expect(p.hintsUsed).toBe(1);
    p = recordGuidedCheck(p, { results: [pass(), fail('x')], attempt: false });
    p = revealStepHint(p);
    expect(p.hintsUsed).toBe(2);
    expect(p.revealed).toEqual([0, 1]);
  });
});

describe('chamado', () => {
  it('entrega com falhas mostra os motivos sem repetir e conta erro', () => {
    const p = recordChallengeCheck(startRun(), [pass(), fail('A'), fail('A'), fail('B', 'sh.ls')]);
    expect(p.current).toBe(0);
    expect(p.errors).toBe(1);
    expect(p.feedback).toEqual([{ message: 'A' }, { message: 'B', concept: 'sh.ls' }]);
  });

  it('entrega com tudo certo conclui', () => {
    const p = recordChallengeCheck(startRun(), [pass(), pass()]);
    expect(isRunComplete(challenge, p)).toBe(true);
  });

  it('dicas abrem em ordem, até acabarem', () => {
    let p = startRun();
    for (let i = 0; i < 5; i++) p = revealNextHint(p, 3);
    expect(p.revealed).toEqual([0, 1, 2]);
    expect(p.hintsUsed).toBe(3);
  });
});

describe('oferta de ajuda da mentora', () => {
  const errorsLimit = balance.stall.errorsOnSameStep;
  const idleLimit = balance.stall.secondsWithoutProgress * 1000;

  it('depois de erros repetidos no mesmo passo', () => {
    let p = startRun();
    for (let i = 0; i < errorsLimit - 1; i++) {
      p = recordGuidedCheck(p, { results: [fail('x')], attempt: true });
    }
    expect(stallReason(guided, p, balance)).toBeNull();
    p = recordGuidedCheck(p, { results: [fail('x')], attempt: true });
    expect(stallReason(guided, p, balance)).toBe('errors');
  });

  it('depois de um tempo parado, com a aba visível', () => {
    let p = tick(startRun(), idleLimit - 1);
    expect(stallReason(guided, p, balance)).toBeNull();
    p = tick(p, 1);
    expect(stallReason(guided, p, balance)).toBe('time');
  });

  it('some se o jogador recusar, abrir a dica ou concluir; volta no próximo passo', () => {
    const stalled = tick(startRun(), idleLimit);
    expect(stallReason(guided, dismissHelp(stalled), balance)).toBeNull();
    expect(stallReason(guided, revealStepHint(stalled), balance)).toBeNull();

    const nextStep = recordGuidedCheck(dismissHelp(stalled), { results: [pass()], attempt: false });
    expect(stallReason(guided, tick(nextStep, idleLimit), balance)).toBe('time');
  });

  it('no chamado, para de oferecer quando todas as dicas já foram abertas', () => {
    if (challenge.stage !== 'challenge') throw new Error('esperava um chamado');
    let p = tick(startRun(), idleLimit);
    for (let i = 0; i < challenge.hints.length; i++) {
      expect(stallReason(challenge, p, balance)).toBe('time');
      p = { ...revealNextHint(p, challenge.hints.length), helpDismissed: false };
    }
    expect(stallReason(challenge, p, balance)).toBeNull();
  });
});
