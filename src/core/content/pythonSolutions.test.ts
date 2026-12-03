/**
 * Missões de Python têm solução: o código inicial não passa, o gabarito passa
 * em todos os validadores/passos, e o código da demonstração roda sem erro.
 * Usa Python de verdade (Pyodide no Node).
 */
import { isPythonValidator, planPythonCheck, planPythonStep } from '@core/validators/python';
import type { PythonQuery } from '@sim/python';
import type { PythonEngine } from '@sim/python/engine';
import { loadTestEngine } from '@sim/python/testEngine';
import { beforeAll, describe, expect, it } from 'vitest';
import { getBundledContent } from './bundledContent';
import type { Mission } from './schemas';

const result = getBundledContent();
if (!result.ok) throw new Error('conteúdo inválido');
const missions = result.content.missions.filter(
  (m): m is Mission & { initialState: { kind: 'python' } } => m.initialState.kind === 'python',
);

let engine: PythonEngine;
beforeAll(async () => {
  engine = await loadTestEngine();
}, 60_000);

const inspect = (code: string, queries: PythonQuery[]) =>
  engine.handle({ type: 'inspect', code, queries });

function stepsPassing(mission: Mission & { stage: 'guided' }, code: string): boolean[] {
  return mission.steps.map((step) => {
    const plan = planPythonStep(step);
    return plan.interpret(inspect(code, plan.queries)).passed;
  });
}

function validatorsPassing(mission: Mission & { stage: 'challenge' }, code: string): boolean[] {
  const plan = planPythonCheck(mission.validators.filter(isPythonValidator));
  return plan.interpret(inspect(code, plan.queries)).map((r) => r.passed);
}

describe.each(missions.map((m) => [m.id, m] as const))('%s', (_id, mission) => {
  if (mission.stage === 'demo') {
    it('o código da demonstração roda sem erro a cada execução', () => {
      let code = mission.initialState.starterCode;
      let runs = 0;
      for (const step of mission.script) {
        if (step.action?.type === 'code') code = step.action.code;
        if (step.action?.type === 'run_code') {
          runs += 1;
          expect(engine.handle({ type: 'run', code }).error).toBeNull();
        }
      }
      expect(runs).toBeGreaterThan(0);
    });
    return;
  }

  const solution = mission.solution && 'code' in mission.solution ? mission.solution.code : '';
  it('tem gabarito em código', () => {
    expect(solution).not.toBe('');
  });

  if (mission.stage === 'guided') {
    it('o código inicial não cumpre o primeiro passo', () => {
      expect(stepsPassing(mission, mission.initialState.starterCode)[0]).toBe(false);
    });
    it('o gabarito cumpre todos os passos', () => {
      expect(stepsPassing(mission, solution).every(Boolean)).toBe(true);
    });
  } else {
    it('todos os validadores são de Python', () => {
      expect(mission.validators.every(isPythonValidator)).toBe(true);
    });
    it('o código inicial não passa', () => {
      expect(validatorsPassing(mission, mission.initialState.starterCode).every(Boolean)).toBe(
        false,
      );
    });
    it('o gabarito passa em todos os validadores', () => {
      expect(validatorsPassing(mission, solution).every(Boolean)).toBe(true);
    });
  }
});

describe('erros comuns de Python são reconhecidos', () => {
  it('py-02: return dentro do for', () => {
    const mission = result.content.missionsById.get('py-02-guided');
    if (mission?.stage !== 'guided') throw new Error('esperava a guiada py-02');
    const code =
      'def calcular_media(notas):\n    total = 0\n    for nota in notas:\n        total = total + nota\n        media = total / len(notas)\n        return media\n';
    const step = mission.steps[1];
    if (!step) throw new Error('passo dividir sumiu');
    const plan = planPythonStep(step);
    const check = plan.interpret(inspect(code, plan.queries));
    expect(check.passed).toBe(false);
    expect(check.mistake).toBe(true);
    expect(check.message).toContain('dentro do `for`');
    expect(check.concept).toBe('py.return'); // o aviso linka a página do return
  });
});
