import { KNOWN_PYTHON_ERRORS, PYTHON_ERROR_VARIANT_KEYS } from '@sim/python';
import { TERMINAL_ERROR_CODES } from '@sim/terminal';
import { PYTHON_EXTRA_KEYS } from '../pythonErrors';
import { z } from 'zod';
import { checkConceptOrder, findPrerequisiteCycle } from './conceptGraph';
import {
  balanceSchema,
  conceptSchema,
  errorExplanationsSchema,
  missionSchema,
  npcSchema,
  ranksSchema,
  sandboxSchema,
  type Balance,
  type Concept,
  type ErrorExplanations,
  type InitialState,
  type Mission,
  type Track,
  type Validator,
  type ValidatorType,
  type Npc,
  type Rank,
  type Sandbox,
} from './schemas';

z.config(z.locales.ptBR());

/** Arquivos brutos de /content, indexados pelo caminho (ex.: content/missions/terminal/x.json). */
export interface RawContent {
  missions: Record<string, unknown>;
  concepts: Record<string, unknown>;
  npcs: Record<string, unknown>;
  balance: { file: string; data: unknown };
  ranks: { file: string; data: unknown };
  /** content/errors/*.json: explicações dos erros, juntadas num só mapa. */
  errors: Record<string, unknown>;
  /** content/sandbox.json: estado inicial do modo livre de cada estação. */
  sandbox: { file: string; data: unknown };
}

export interface GameContent {
  /** Em ordem estável (por id). */
  missions: readonly Mission[];
  missionsById: ReadonlyMap<string, Mission>;
  concepts: ReadonlyMap<string, Concept>;
  npcs: ReadonlyMap<string, Npc>;
  ranks: readonly Rank[];
  balance: Balance;
  /** Código do erro (ou `código.variação`, ou `_hint.*`) → explicação em português. */
  errorExplanations: ErrorExplanations;
  sandbox: Sandbox;
}

/** Chaves extras obrigatórias em content/errors, além de um texto por código de erro. */
export const TERMINAL_HINT_KEYS = [
  '_hint.caseMatch',
  '_hint.suggestion',
  '_hint.windows',
  '_hint.globNoMatch',
] as const;

export interface ContentIssue {
  file: string;
  message: string;
}

export type ContentResult =
  { ok: true; content: GameContent } | { ok: false; issues: ContentIssue[] };

/** Tipo de estado inicial esperado por trilha (trilhas futuras ainda sem estado definido). */
const STATE_KIND_BY_TRACK: Partial<Record<Track, InitialState['kind']>> = {
  terminal: 'terminal',
  python: 'python',
  network: 'network',
};

/** Tipos de validador que cada trilha sabe executar (cada simulador entende os seus). */
const VALIDATOR_TYPES_BY_TRACK: Partial<Record<Track, readonly ValidatorType[]>> = {
  terminal: ['fs_exists', 'fs_not_exists', 'fs_glob_count', 'command_ran'],
  python: ['python_function_defined', 'python_tests', 'python_ast'],
  network: ['net_ping', 'net_iface_in_subnet', 'net_default_gateway', 'command_ran'],
};

function validatorsOf(mission: Mission): { where: string; validator: Validator }[] {
  if (mission.stage === 'challenge') {
    return mission.validators.map((validator, i) => ({ where: `validators.${i}`, validator }));
  }
  if (mission.stage === 'guided') {
    return mission.steps.flatMap((step, i) => [
      { where: `steps.${i}.validator`, validator: step.validator },
      ...step.commonMistakes.map((m, j) => ({
        where: `steps.${i}.commonMistakes.${j}.detector`,
        validator: m.detector,
      })),
    ]);
  }
  return [];
}

function formatZodError(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(raiz)';
    return `${path}: ${issue.message}`;
  });
}

function baseName(file: string): string {
  return (file.split('/').pop() ?? file).replace(/\.json$/, '');
}

function parseCollection<T extends { id: string }>(
  files: Record<string, unknown>,
  schema: z.ZodType<T>,
  kind: string,
  issues: ContentIssue[],
): Map<string, { item: T; file: string }> {
  const result = new Map<string, { item: T; file: string }>();
  for (const [file, data] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      for (const message of formatZodError(parsed.error)) issues.push({ file, message });
      continue;
    }
    const item = parsed.data;
    if (baseName(file) !== item.id) {
      issues.push({
        file,
        message: `O nome do arquivo deve ser igual ao id: renomeie para "${item.id}.json".`,
      });
    }
    const existing = result.get(item.id);
    if (existing) {
      issues.push({
        file,
        message: `${kind} "${item.id}" duplicado (também em ${existing.file}).`,
      });
      continue;
    }
    result.set(item.id, { item, file });
  }
  return result;
}

function parseSingle<T>(
  entry: { file: string; data: unknown },
  schema: z.ZodType<T>,
  issues: ContentIssue[],
): T | null {
  const parsed = schema.safeParse(entry.data);
  if (parsed.success) return parsed.data;
  for (const message of formatZodError(parsed.error)) issues.push({ file: entry.file, message });
  return null;
}

/** Junta os arquivos de explicação de erros, sem chaves repetidas, e exige uma por código. */
function mergeErrorFiles(
  files: Record<string, unknown>,
  issues: ContentIssue[],
): ErrorExplanations {
  const merged: Record<string, string> = {};
  const origin = new Map<string, string>();
  for (const [file, data] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = parseSingle({ file, data }, errorExplanationsSchema, issues);
    if (!parsed) continue;
    for (const [key, text] of Object.entries(parsed)) {
      const first = origin.get(key);
      if (first)
        issues.push({ file, message: `Explicação "${key}" repetida (também em ${first}).` });
      origin.set(key, file);
      merged[key] = text;
    }
  }
  const required = [
    ...TERMINAL_ERROR_CODES,
    ...TERMINAL_HINT_KEYS,
    ...KNOWN_PYTHON_ERRORS,
    ...PYTHON_ERROR_VARIANT_KEYS,
    ...PYTHON_EXTRA_KEYS,
  ];
  for (const key of required) {
    if (!(key in merged)) {
      issues.push({ file: 'content/errors', message: `Falta a explicação para "${key}".` });
    }
  }
  return merged;
}

/** Valida todo o conteúdo: schemas, referências cruzadas e ordem de ensino dos conceitos. */
export function validateContent(raw: RawContent): ContentResult {
  const issues: ContentIssue[] = [];

  const missions = parseCollection(raw.missions, missionSchema, 'Missão', issues);
  const concepts = parseCollection(raw.concepts, conceptSchema, 'Conceito', issues);
  const npcs = parseCollection(raw.npcs, npcSchema, 'NPC', issues);
  const balance = parseSingle(raw.balance, balanceSchema, issues);
  const ranks = parseSingle(raw.ranks, ranksSchema, issues);
  const errorExplanations = mergeErrorFiles(raw.errors, issues);
  const sandbox = parseSingle(raw.sandbox, sandboxSchema, issues);
  const sessionHostIssue = (state: { sessionHost: string; hosts: { id: string }[] }) =>
    state.hosts.some((h) => h.id === state.sessionHost)
      ? null
      : `sessionHost "${state.sessionHost}" não está na lista de hosts.`;
  if (sandbox) {
    const problem = sessionHostIssue(sandbox.network);
    if (problem) issues.push({ file: raw.sandbox.file, message: `network: ${problem}` });
  }

  if (ranks) {
    const seen = new Set<string>();
    for (const rank of ranks) {
      if (seen.has(rank.id)) {
        issues.push({ file: raw.ranks.file, message: `Cargo "${rank.id}" duplicado.` });
      }
      seen.add(rank.id);
    }
  }
  const rankIds = new Set(ranks?.map((r) => r.id));

  // Referências cruzadas de cada missão.
  for (const { item: mission, file } of missions.values()) {
    const ref = (message: string) => issues.push({ file, message });

    if (ranks && !rankIds.has(mission.minRank)) {
      ref(`Cargo mínimo "${mission.minRank}" não existe em ranks.json.`);
    }
    if (!npcs.has(mission.requester)) {
      ref(`Solicitante "${mission.requester}" não existe em content/npcs.`);
    }
    for (const prereq of mission.prerequisites) {
      if (prereq === mission.id) ref('Uma missão não pode ser pré-requisito de si mesma.');
      else if (!missions.has(prereq)) ref(`Pré-requisito "${prereq}" não existe.`);
    }
    for (const concept of [...mission.teaches, ...mission.requires]) {
      if (!concepts.has(concept)) {
        ref(`Conceito "${concept}" não tem página em content/concepts (crie ${concept}.json).`);
      }
    }
    if (mission.stage === 'demo' && mission.teaches.length === 0) {
      ref('Uma demonstração precisa ensinar pelo menos um conceito ("teaches").');
    }
    if (mission.stage !== 'demo' && mission.requires.length === 0) {
      ref(
        'Missões guiadas e chamados precisam praticar conceitos já ensinados ("requires" não pode ficar vazio).',
      );
    }
    const expectedState = STATE_KIND_BY_TRACK[mission.track];
    if (expectedState && mission.initialState.kind !== expectedState) {
      ref(
        `A trilha "${mission.track}" espera initialState.kind = "${expectedState}", mas recebeu "${mission.initialState.kind}".`,
      );
    }
    const allowed = VALIDATOR_TYPES_BY_TRACK[mission.track];
    for (const { where, validator } of validatorsOf(mission)) {
      if (allowed && !allowed.includes(validator.type)) {
        ref(
          `${where}: o validador "${validator.type}" não serve para a trilha "${mission.track}".`,
        );
      }
      if (validator.concept && !concepts.has(validator.concept)) {
        ref(`${where}: o conceito "${validator.concept}" não tem página em content/concepts.`);
      }
    }
    if (mission.stage === 'guided') {
      mission.steps.forEach((step, i) => {
        step.commonMistakes.forEach((m, j) => {
          if (m.concept && !concepts.has(m.concept)) {
            ref(
              `steps.${i}.commonMistakes.${j}: o conceito "${m.concept}" não tem página em content/concepts.`,
            );
          }
        });
      });
    }
    if (mission.initialState.kind === 'network') {
      const problem = sessionHostIssue(mission.initialState);
      if (problem) ref(problem);
    }
  }

  // Ordem de ensino: só faz sentido sem ciclos.
  const missionList = [...missions.values()].map((m) => m.item);
  const fileOf = (id: string) => missions.get(id)?.file ?? 'content/missions';
  const cycle = findPrerequisiteCycle(missionList);
  if (cycle) {
    issues.push({
      file: fileOf(cycle[0] ?? ''),
      message: `Ciclo de pré-requisitos: ${cycle.join(' → ')}.`,
    });
  } else {
    for (const issue of checkConceptOrder(missionList)) {
      issues.push({ file: fileOf(issue.missionId), message: issue.message });
    }
  }

  if (issues.length > 0 || !balance || !ranks || !sandbox) {
    return { ok: false, issues };
  }

  const sortedMissions = missionList.sort((a, b) => a.id.localeCompare(b.id));
  return {
    ok: true,
    content: {
      missions: sortedMissions,
      missionsById: new Map(sortedMissions.map((m) => [m.id, m])),
      concepts: new Map([...concepts].map(([id, { item }]) => [id, item])),
      npcs: new Map([...npcs].map(([id, { item }]) => [id, item])),
      ranks,
      balance,
      errorExplanations,
      sandbox,
    },
  };
}
