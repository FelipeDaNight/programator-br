/**
 * Grafo de pré-requisitos entre missões e a regra pedagógica central:
 * nenhuma missão pode exigir um conceito que não foi ensinado antes.
 *
 * "Antes" é definido pelo grafo (fecho transitivo de `prerequisites`),
 * nunca pela ordem dos arquivos.
 */

export interface GraphMission {
  id: string;
  prerequisites: readonly string[];
  teaches: readonly string[];
  requires: readonly string[];
}

export interface GraphIssue {
  missionId: string;
  message: string;
}

/** Devolve um ciclo de pré-requisitos (lista de ids, fechando no primeiro) ou null. */
export function findPrerequisiteCycle(missions: readonly GraphMission[]): string[] | null {
  const byId = new Map(missions.map((m) => [m.id, m]));
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    const current = state.get(id);
    if (current === 'done') return null;
    if (current === 'visiting') {
      return [...stack.slice(stack.indexOf(id)), id];
    }
    state.set(id, 'visiting');
    stack.push(id);
    for (const prereq of byId.get(id)?.prerequisites ?? []) {
      if (!byId.has(prereq)) continue; // pré-requisito inexistente é reportado em outro lugar
      const cycle = visit(prereq);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(id, 'done');
    return null;
  };

  for (const mission of missions) {
    const cycle = visit(mission.id);
    if (cycle) return cycle;
  }
  return null;
}

/** Todas as missões que precisam estar concluídas antes de `missionId` (sem incluí-la). */
export function prerequisiteClosure(
  missionId: string,
  byId: ReadonlyMap<string, GraphMission>,
): Set<string> {
  const closure = new Set<string>();
  const pending = [...(byId.get(missionId)?.prerequisites ?? [])];
  while (pending.length > 0) {
    const id = pending.pop();
    if (id === undefined || closure.has(id)) continue;
    closure.add(id);
    pending.push(...(byId.get(id)?.prerequisites ?? []));
  }
  return closure;
}

/**
 * Verifica a ordem de ensino. Pressupõe que não há ciclos.
 * - todo `requires` precisa estar em `teaches` de alguma missão do fecho de pré-requisitos;
 * - uma missão não pode exigir e ensinar o mesmo conceito.
 */
export function checkConceptOrder(missions: readonly GraphMission[]): GraphIssue[] {
  const byId = new Map(missions.map((m) => [m.id, m]));
  const issues: GraphIssue[] = [];

  for (const mission of missions) {
    const closure = prerequisiteClosure(mission.id, byId);
    const taughtBefore = new Set<string>();
    for (const id of closure) {
      for (const concept of byId.get(id)?.teaches ?? []) taughtBefore.add(concept);
    }

    for (const concept of mission.requires) {
      if (mission.teaches.includes(concept)) {
        issues.push({
          missionId: mission.id,
          message: `O conceito "${concept}" aparece em "requires" e em "teaches" da mesma missão.`,
        });
      } else if (!taughtBefore.has(concept)) {
        const teachers = missions.filter((m) => m.teaches.includes(concept)).map((m) => m.id);
        const quoted = teachers.map((t) => `"${t}"`).join(', ');
        const suggestion =
          teachers.length === 0
            ? ' Nenhuma missão ensina esse conceito ainda.'
            : teachers.length === 1
              ? ` Ele é ensinado em ${quoted}; adicione essa missão aos pré-requisitos.`
              : ` Ele é ensinado em ${quoted}; adicione uma delas aos pré-requisitos.`;
        issues.push({
          missionId: mission.id,
          message: `Exige o conceito "${concept}", que não é ensinado por nenhum pré-requisito.${suggestion}`,
        });
      }
    }
  }
  return issues;
}
