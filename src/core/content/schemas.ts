import { z } from 'zod';

/**
 * Schemas do conteúdo do jogo (tudo que vive em /content).
 *
 * Os validadores de missão são definidos aqui como dados; os executores
 * de cada tipo entram junto com os simuladores (etapas 3 a 5).
 */

// ─── Identificadores ───────────────────────────────────────────────────────

const kebabId = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens (ex.: term-01-demo)');

export const missionIdSchema = kebabId;
export const npcIdSchema = kebabId;
export const rankIdSchema = kebabId;

/** Conceitos têm prefixo de trilha: `sh.mkdir`, `py.for`, `net.gateway`. */
export const conceptIdSchema = z
  .string()
  .regex(
    /^(sh|py|net|sql|hw)\.[a-z0-9]+(-[a-z0-9]+)*$/,
    'Conceito deve ter prefixo sh., py., net., sql. ou hw. (ex.: sh.mkdir)',
  );

export const trackSchema = z.enum(['terminal', 'python', 'network', 'sql', 'hardware']);
export const stageSchema = z.enum(['demo', 'guided', 'challenge']);

/** Estações do escritório. Uma estação nova exige um objeto 3D, logo, código. */
export const stationSchema = z.enum(['workstation', 'rack']);
export type Station = z.infer<typeof stationSchema>;

const absolutePath = z
  .string()
  .regex(/^\/([^/]+(\/[^/]+)*)?$/, 'Caminho absoluto, ex.: /home/estagiario/logs');

/** Endereço IPv4 com prefixo CIDR, ex.: 192.168.1.10/24. */
const ipv4 = z.string().regex(/^(\d{1,3}\.){3}\d{1,3}$/, 'Endereço IPv4, ex.: 192.168.1.1');
const ipv4Cidr = z
  .string()
  .regex(/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/, 'Endereço com prefixo, ex.: 192.168.1.10/24');

/** Texto curto: no máximo N linhas (explicação antes da prática). */
const maxLines = (n: number) =>
  z
    .string()
    .min(1)
    .refine((text) => text.trim().split('\n').length <= n, `Use no máximo ${n} linhas`);

// ─── Valores JSON (argumentos e retornos de testes de Python) ──────────────

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

// ─── Validadores ───────────────────────────────────────────────────────────

/**
 * Campos comuns a todo validador:
 * - `message`: feedback em português quando falha; aceita {got} e {expected}.
 * - `concept`: conceito que o validador exercita; o feedback linka a página do manual.
 */
const validatorBase = {
  message: z.string().optional(),
  concept: conceptIdSchema.optional(),
};

const pythonTestCase = z.object({
  args: z.array(jsonValueSchema),
  expected: jsonValueSchema,
  /** Tolerância absoluta para números de ponto flutuante. */
  tolerance: z.number().nonnegative().optional(),
});

const astRule = z.union([
  z.object({ node: z.enum(['Return', 'For', 'While', 'If', 'Assign', 'AugAssign']) }),
  z.object({ call: z.string().min(1) }),
]);

export const validatorSchema = z.discriminatedUnion('type', [
  // Python
  z.object({
    type: z.literal('python_function_defined'),
    function: z.string().min(1),
    params: z.number().int().nonnegative().optional(),
    ...validatorBase,
  }),
  z.object({
    type: z.literal('python_tests'),
    function: z.string().min(1),
    cases: z.array(pythonTestCase).min(1),
    ...validatorBase,
  }),
  z.object({
    type: z.literal('python_ast'),
    /** Restringe a verificação ao corpo desta função (opcional). */
    function: z.string().min(1).optional(),
    must: z.array(astRule).min(1),
    ...validatorBase,
  }),
  // Terminal / sistema de arquivos
  z.object({
    type: z.literal('fs_exists'),
    path: absolutePath,
    nodeType: z.enum(['file', 'dir']),
    ...validatorBase,
  }),
  z.object({
    type: z.literal('fs_not_exists'),
    path: absolutePath,
    ...validatorBase,
  }),
  z.object({
    type: z.literal('fs_glob_count'),
    /** Glob absoluto, ex.: /home/estagiario/*.log */
    pattern: z.string().startsWith('/'),
    equals: z.number().int().nonnegative(),
    ...validatorBase,
  }),
  z.object({
    type: z.literal('command_ran'),
    command: z.string().min(1),
    /** Caminho absoluto em que o comando atuou (já resolvido). */
    target: absolutePath.optional(),
    /** Só conta se executado depois que os demais validadores foram satisfeitos. */
    afterOthers: z.boolean().optional(),
    ...validatorBase,
  }),
  // Rede
  z.object({
    type: z.literal('net_ping'),
    from: kebabId,
    to: ipv4,
    expect: z.boolean().default(true),
    ...validatorBase,
  }),
  z.object({
    type: z.literal('net_iface_in_subnet'),
    host: kebabId,
    iface: z.string().min(1),
    subnet: ipv4Cidr,
    ...validatorBase,
  }),
  z.object({
    type: z.literal('net_default_gateway'),
    host: kebabId,
    gateway: ipv4,
    ...validatorBase,
  }),
]);

export type Validator = z.infer<typeof validatorSchema>;
export type ValidatorType = Validator['type'];

// ─── Estado inicial das tarefas ────────────────────────────────────────────

/** Árvore de arquivos: texto = arquivo (conteúdo), objeto = diretório. */
export interface FsTree {
  [name: string]: string | FsTree;
}

const fsEntryName = z
  .string()
  .regex(/^[^/]+$/, 'Nome de arquivo não pode conter "/"')
  .refine((n) => n !== '.' && n !== '..', 'Nome reservado');

export const fsTreeSchema: z.ZodType<FsTree> = z.lazy(() =>
  z.record(fsEntryName, z.union([z.string(), fsTreeSchema])),
);

export const terminalStateSchema = z.object({
  kind: z.literal('terminal'),
  user: z.string().regex(/^[a-z_][a-z0-9_-]*$/),
  cwd: absolutePath,
  fs: fsTreeSchema,
});

export const pythonStateSchema = z.object({
  kind: z.literal('python'),
  starterCode: z.string(),
});

const networkInterface = z.object({
  name: z.string().min(1),
  /** Ausente = interface sem endereço configurado. */
  address: ipv4Cidr.optional(),
  /** Segmento L2 (um switch). Interfaces no mesmo segmento se enxergam. */
  segment: kebabId,
});

const networkHost = z.object({
  id: kebabId,
  name: z.string().min(1),
  kind: z.enum(['pc', 'server', 'router']),
  interfaces: z.array(networkInterface).min(1),
  gateway: ipv4.optional(),
});

export const networkStateSchema = z.object({
  kind: z.literal('network'),
  /** Host em que o terminal do jogador está aberto. */
  sessionHost: kebabId,
  hosts: z.array(networkHost).min(1),
});

export const initialStateSchema = z.discriminatedUnion('kind', [
  terminalStateSchema,
  pythonStateSchema,
  networkStateSchema,
]);
export type InitialState = z.infer<typeof initialStateSchema>;
export type NetworkHost = z.infer<typeof networkHost>;

/** Modo livre (sandbox) de cada estação: o que aparece ao usar o computador ou o rack sem chamado. */
export const sandboxSchema = z.object({
  /** Terminal da área de trabalho. */
  terminal: terminalStateSchema,
  /** Código inicial do editor de Python. */
  python: pythonStateSchema,
  /** Rede do escritório, aberta pelo rack. */
  network: networkStateSchema,
});
export type Sandbox = z.infer<typeof sandboxSchema>;

// ─── Estágios: demo, guiada, chamado ───────────────────────────────────────

/** Ação que a mentora executa num passo da demonstração. */
const demoAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('command'),
    input: z.string().min(1),
    /** O comando falha de propósito (a mentora mostra um erro e como corrigir). */
    expectFailure: z.boolean().optional(),
  }),
  /** Substitui o conteúdo inteiro do editor (facilita voltar passos). */
  z.object({ type: z.literal('code'), code: z.string() }),
  z.object({ type: z.literal('run_code') }),
]);

export const demoStepSchema = z.object({
  /** Balão da mentora explicando o porquê do passo. */
  say: z.string().min(1),
  action: demoAction.optional(),
});
export type DemoStep = z.infer<typeof demoStepSchema>;

const commonMistake = z.object({
  /** Quando este validador PASSA, o jogador cometeu o erro descrito. */
  detector: validatorSchema,
  message: z.string().min(1),
  /** Página do manual do aviso; sem ele, vale o conceito do validador do passo. */
  concept: conceptIdSchema.optional(),
});

export const guidedStepSchema = z.object({
  id: kebabId,
  instruction: z.string().min(1),
  validator: validatorSchema,
  hint: z.string().min(1),
  commonMistakes: z.array(commonMistake).default([]),
});
export type GuidedStep = z.infer<typeof guidedStepSchema>;

// ─── Missão ────────────────────────────────────────────────────────────────

/**
 * Gabarito (não aparece para o jogador): usado nos testes para garantir que
 * toda missão tem solução e que os validadores aceitam a resposta certa.
 */
const solutionSchema = z.union([
  z.object({ commands: z.array(z.string().min(1)).min(1) }),
  z.object({ code: z.string().min(1) }),
]);
export type Solution = z.infer<typeof solutionSchema>;

const missionBase = z.object({
  id: missionIdSchema,
  title: z.string().min(1),
  track: trackSchema,
  minRank: rankIdSchema,
  station: stationSchema,
  requester: npcIdSchema,
  prerequisites: z.array(missionIdSchema).default([]),
  teaches: z.array(conceptIdSchema).default([]),
  requires: z.array(conceptIdSchema).default([]),
  ticket: z.object({
    summary: z.string().min(1).max(80),
    body: z.string().min(1),
  }),
  /** Explicação curta antes da prática (máx. 5 linhas). */
  lesson: maxLines(5).optional(),
  initialState: initialStateSchema,
});

export const missionSchema = z.discriminatedUnion('stage', [
  missionBase.extend({
    stage: z.literal('demo'),
    script: z.array(demoStepSchema).min(1),
  }),
  missionBase.extend({
    stage: z.literal('guided'),
    xp: z.number().int().positive(),
    steps: z.array(guidedStepSchema).min(1),
    solution: solutionSchema.optional(),
  }),
  missionBase.extend({
    stage: z.literal('challenge'),
    xp: z.number().int().positive(),
    validators: z.array(validatorSchema).min(1),
    hints: z.array(z.string().min(1)).min(1).max(3),
    solution: solutionSchema.optional(),
  }),
]);

export type Mission = z.infer<typeof missionSchema>;
export type Stage = Mission['stage'];
export type Track = z.infer<typeof trackSchema>;

// ─── Conceito (= página do Manual do Técnico) ──────────────────────────────

export const conceptSchema = z.object({
  id: conceptIdSchema,
  title: z.string().min(1),
  /** "O que é", em linguagem simples. */
  summary: maxLines(5),
  example: z.object({
    code: z.string().min(1),
    explanation: z.string().min(1),
  }),
  commonMistakes: z
    .array(z.object({ mistake: z.string().min(1), fix: z.string().min(1) }))
    .default([]),
});
export type Concept = z.infer<typeof conceptSchema>;

// ─── NPC ───────────────────────────────────────────────────────────────────

export const npcSchema = z.object({
  id: npcIdSchema,
  name: z.string().min(1),
  role: z.string().min(1),
  department: z.string().min(1),
  /** Fase 1: retrato 2D gerado a partir de iniciais e cor. */
  avatar: z.object({
    initials: z.string().min(1).max(2),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
});
export type Npc = z.infer<typeof npcSchema>;

// ─── Cargos e balanceamento ────────────────────────────────────────────────

export const ranksSchema = z
  .array(
    z.object({
      id: rankIdSchema,
      title: z.string().min(1),
      xpRequired: z.number().int().nonnegative(),
      /** O que a mentora diz ao promover o jogador a este cargo. */
      promotion: z.string().min(1).optional(),
    }),
  )
  .min(1)
  .refine((ranks) => ranks[0]?.xpRequired === 0, 'O primeiro cargo deve exigir 0 XP')
  .refine(
    (ranks) => ranks.every((r, i) => i === 0 || r.xpRequired > (ranks[i - 1]?.xpRequired ?? 0)),
    'Os cargos devem estar em ordem crescente de XP',
  );
export type Rank = z.infer<typeof ranksSchema>[number];

const scoredStage = z.object({
  /** Bônus máximo, como fração do XP base (0.3 = 30%). */
  bonusRatio: z.number().min(0).max(1),
  /** Quantas dicas zeram o bônus (3 = cada dica tira 1/3). */
  hintsToLoseBonus: z.number().int().positive(),
});

export const balanceSchema = z.object({
  stages: z.object({
    demo: z.object({ xp: z.number().int().nonnegative() }),
    guided: scoredStage,
    challenge: scoredStage,
  }),
  stall: z.object({
    /** Segundos com a aba visível e sem progresso até a mentora oferecer ajuda. */
    secondsWithoutProgress: z.number().positive(),
    /** Erros no mesmo passo até a mentora oferecer ajuda. */
    errorsOnSameStep: z.number().int().positive(),
  }),
});
export type Balance = z.infer<typeof balanceSchema>;

// ─── Explicações de erros ──────────────────────────────────────────────────

/** Código do erro (ou `código.comando`, ou `_hint.*`) → explicação com {parâmetros}. */
export const errorExplanationsSchema = z.record(z.string().min(1), z.string().min(1));
export type ErrorExplanations = z.infer<typeof errorExplanationsSchema>;
