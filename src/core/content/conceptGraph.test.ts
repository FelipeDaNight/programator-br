import { describe, expect, it } from 'vitest';
import {
  checkConceptOrder,
  findPrerequisiteCycle,
  prerequisiteClosure,
  type GraphMission,
} from './conceptGraph';

const m = (
  id: string,
  prerequisites: string[] = [],
  teaches: string[] = [],
  requires: string[] = [],
): GraphMission => ({ id, prerequisites, teaches, requires });

describe('findPrerequisiteCycle', () => {
  it('não acusa ciclo num grafo acíclico', () => {
    expect(findPrerequisiteCycle([m('a'), m('b', ['a']), m('c', ['a', 'b'])])).toBeNull();
  });

  it('encontra um ciclo indireto e mostra o caminho', () => {
    const cycle = findPrerequisiteCycle([m('a', ['c']), m('b', ['a']), m('c', ['b'])]);
    expect(cycle).not.toBeNull();
    expect(cycle?.[0]).toBe(cycle?.at(-1));
    expect(new Set(cycle)).toEqual(new Set(['a', 'b', 'c']));
  });

  it('ignora pré-requisitos inexistentes (reportados em outro lugar)', () => {
    expect(findPrerequisiteCycle([m('a', ['fantasma'])])).toBeNull();
  });
});

describe('prerequisiteClosure', () => {
  it('inclui pré-requisitos indiretos, mas não a própria missão', () => {
    const missions = [m('a'), m('b', ['a']), m('c', ['b']), m('d')];
    const byId = new Map(missions.map((x) => [x.id, x]));
    expect(prerequisiteClosure('c', byId)).toEqual(new Set(['a', 'b']));
  });
});

describe('checkConceptOrder', () => {
  it('aceita conceito ensinado por um pré-requisito indireto', () => {
    const issues = checkConceptOrder([
      m('demo', [], ['sh.mkdir']),
      m('guiada', ['demo']),
      m('chamado', ['guiada'], [], ['sh.mkdir']),
    ]);
    expect(issues).toEqual([]);
  });

  it('rejeita conceito ensinado por missão que não é pré-requisito, e sugere qual adicionar', () => {
    const issues = checkConceptOrder([
      m('demo', [], ['sh.mkdir']),
      m('chamado', [], [], ['sh.mkdir']),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.missionId).toBe('chamado');
    expect(issues[0]?.message).toContain('"demo"');
  });

  it('rejeita conceito que ninguém ensina', () => {
    const issues = checkConceptOrder([m('chamado', [], [], ['py.for'])]);
    expect(issues[0]?.message).toContain('Nenhuma missão ensina');
  });

  it('rejeita missão que exige e ensina o mesmo conceito', () => {
    const issues = checkConceptOrder([m('x', [], ['py.for'], ['py.for'])]);
    expect(issues[0]?.message).toContain('mesma missão');
  });
});
