import { describe, expect, it } from 'vitest';
import { collectBundledContent } from './bundledContent';
import { validateContent, type RawContent } from './validateContent';

/** Cópia profunda do conteúdo real, para cada teste quebrar uma coisa diferente. */
function rawCopy(): RawContent {
  return structuredClone(collectBundledContent());
}

type Json = Record<string, unknown>;

function missionFile(raw: RawContent, id: string): { path: string; data: Json } {
  const entry = Object.entries(raw.missions).find(([path]) => path.endsWith(`/${id}.json`));
  if (!entry) throw new Error(`missão ${id} não encontrada no conteúdo`);
  return { path: entry[0], data: entry[1] as Json };
}

function issuesOf(raw: RawContent): string[] {
  const result = validateContent(raw);
  return result.ok ? [] : result.issues.map((i) => `${i.file}: ${i.message}`);
}

describe('conteúdo real em /content', () => {
  it('é válido', () => {
    expect(issuesOf(rawCopy())).toEqual([]);
  });

  it('tem as 9 missões da Fase 1: demo, guiada e chamado em cada trilha', () => {
    const result = validateContent(rawCopy());
    if (!result.ok) throw new Error('conteúdo inválido');
    for (const track of ['terminal', 'python', 'network'] as const) {
      const stages = result.content.missions.filter((m) => m.track === track).map((m) => m.stage);
      expect(stages.sort()).toEqual(['challenge', 'demo', 'guided']);
    }
  });
});

describe('validateContent detecta problemas', () => {
  it('conceito exigido sem ter sido ensinado antes', () => {
    const raw = rawCopy();
    missionFile(raw, 'term-02-guided').data.prerequisites = [];
    const issues = issuesOf(raw);
    expect(issues.some((i) => i.includes('term-02-guided') && i.includes('sh.mkdir'))).toBe(true);
  });

  it('ciclo de pré-requisitos', () => {
    const raw = rawCopy();
    missionFile(raw, 'term-01-demo').data.prerequisites = ['term-03-challenge'];
    expect(issuesOf(raw).some((i) => i.includes('Ciclo de pré-requisitos'))).toBe(true);
  });

  it('pré-requisito, NPC, cargo e conceito inexistentes', () => {
    const raw = rawCopy();
    const { data } = missionFile(raw, 'py-03-challenge');
    data.prerequisites = ['missao-fantasma'];
    data.requester = 'npc-fantasma';
    data.minRank = 'diretor';
    data.requires = ['py.fantasma'];
    const issues = issuesOf(raw).join('\n');
    expect(issues).toContain('"missao-fantasma" não existe');
    expect(issues).toContain('"npc-fantasma" não existe');
    expect(issues).toContain('"diretor" não existe');
    expect(issues).toContain('"py.fantasma" não tem página');
  });

  it('conceito inexistente num validador ou num erro comum', () => {
    const raw = rawCopy();
    const { data } = missionFile(raw, 'py-02-guided');
    const step = (
      data.steps as { validator: { concept?: string }; commonMistakes: { concept?: string }[] }[]
    )[1];
    if (!step?.commonMistakes[0]) throw new Error('py-02 mudou');
    step.validator.concept = 'py.sumiu';
    step.commonMistakes[0].concept = 'py.tambem-sumiu';
    const issues = issuesOf(raw).join('\n');
    expect(issues).toContain('steps.1.validator: o conceito "py.sumiu"');
    expect(issues).toContain('steps.1.commonMistakes.0: o conceito "py.tambem-sumiu"');
  });

  it('nome do arquivo diferente do id', () => {
    const raw = rawCopy();
    missionFile(raw, 'py-01-demo').data.id = 'py-01-outro';
    expect(issuesOf(raw).some((i) => i.includes('renomeie para "py-01-outro.json"'))).toBe(true);
  });

  it('ids duplicados', () => {
    const raw = rawCopy();
    const { data } = missionFile(raw, 'py-01-demo');
    raw.missions['content/missions/python/copia/py-01-demo.json'] = structuredClone(data);
    expect(issuesOf(raw).some((i) => i.includes('duplicado'))).toBe(true);
  });

  it('erro de schema com caminho do campo, em português', () => {
    const raw = rawCopy();
    const { path, data } = missionFile(raw, 'py-03-challenge');
    data.hints = ['1', '2', '3', '4'];
    const issues = issuesOf(raw);
    expect(issues.some((i) => i.startsWith(path) && i.includes('hints'))).toBe(true);
  });

  it('explicação curta com mais de 5 linhas', () => {
    const raw = rawCopy();
    missionFile(raw, 'term-02-guided').data.lesson = 'a\nb\nc\nd\ne\nf';
    expect(issuesOf(raw).some((i) => i.includes('lesson') && i.includes('5 linhas'))).toBe(true);
  });

  it('chamado sem conceitos exigidos', () => {
    const raw = rawCopy();
    missionFile(raw, 'term-03-challenge').data.requires = [];
    expect(issuesOf(raw).some((i) => i.includes('"requires" não pode ficar vazio'))).toBe(true);
  });

  it('estado inicial incompatível com a trilha', () => {
    const raw = rawCopy();
    missionFile(raw, 'py-03-challenge').data.initialState = {
      kind: 'terminal',
      user: 'estagiario',
      cwd: '/',
      fs: {},
    };
    expect(issuesOf(raw).some((i) => i.includes('initialState.kind = "python"'))).toBe(true);
  });

  it('cargos fora de ordem', () => {
    const raw = rawCopy();
    raw.ranks.data = [
      { id: 'estagiario', title: 'Estagiário', xpRequired: 0 },
      { id: 'junior', title: 'Júnior', xpRequired: 500 },
      { id: 'pleno', title: 'Pleno', xpRequired: 300 },
    ];
    expect(issuesOf(raw).some((i) => i.includes('ordem crescente'))).toBe(true);
  });

  it('validador de outra trilha', () => {
    const raw = rawCopy();
    const { data } = missionFile(raw, 'term-03-challenge');
    (data.validators as Json[])[0] = { type: 'net_ping', from: 'pc-01', to: '10.0.0.1' };
    expect(issuesOf(raw).join('\n')).toContain(
      'validators.0: o validador "net_ping" não serve para a trilha "terminal"',
    );
  });

  it('explicação de erro do terminal faltando', () => {
    const raw = rawCopy();
    delete (raw.errors['content/errors/terminal.json'] as Json).not_found;
    expect(issuesOf(raw)).toEqual(['content/errors: Falta a explicação para "not_found".']);
  });

  it('explicação de erro repetida em dois arquivos', () => {
    const raw = rawCopy();
    raw.errors['content/errors/zz-extra.json'] = { not_found: 'outra' };
    expect(issuesOf(raw)).toEqual([
      'content/errors/zz-extra.json: Explicação "not_found" repetida (também em content/errors/terminal.json).',
    ]);
  });

  it('JSON de balanceamento inválido', () => {
    const raw = rawCopy();
    raw.balance.data = { stages: { demo: { xp: -1 } } };
    expect(issuesOf(raw).some((i) => i.startsWith('content/balance.json'))).toBe(true);
  });

  it('modo livre com o terminal da rede num host que não existe', () => {
    const raw = rawCopy();
    ((raw.sandbox.data as Json).network as Json).sessionHost = 'pc-fantasma';
    expect(issuesOf(raw)).toEqual([
      'content/sandbox.json: network: sessionHost "pc-fantasma" não está na lista de hosts.',
    ]);
  });

  it('modo livre faltando', () => {
    const raw = rawCopy();
    raw.sandbox.data = undefined;
    expect(issuesOf(raw).some((i) => i.startsWith('content/sandbox.json'))).toBe(true);
  });
});
