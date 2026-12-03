/**
 * Valida todo o /content (schemas, referências e ordem de ensino).
 * Roda no `prebuild` e pode ser chamado com `npm run validate:content`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { validateContent, type RawContent } from '../src/core/content/validateContent';

const root = join(import.meta.dirname, '..');

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { __jsonError: String(error) };
  }
}

function collect(dir: string, recursive: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const abs = join(root, dir);
  for (const name of readdirSync(abs)) {
    const full = join(abs, name);
    if (statSync(full).isDirectory()) {
      if (recursive) Object.assign(out, collect(relative(root, full), true));
    } else if (name.endsWith('.json')) {
      out[relative(root, full).split('\\').join('/')] = readJson(full);
    }
  }
  return out;
}

const raw: RawContent = {
  missions: collect('content/missions', true),
  concepts: collect('content/concepts', false),
  npcs: collect('content/npcs', false),
  balance: { file: 'content/balance.json', data: readJson(join(root, 'content/balance.json')) },
  ranks: { file: 'content/ranks.json', data: readJson(join(root, 'content/ranks.json')) },
  errors: collect('content/errors', false),
  sandbox: { file: 'content/sandbox.json', data: readJson(join(root, 'content/sandbox.json')) },
};

const result = validateContent(raw);
if (result.ok) {
  const { missions, concepts, npcs } = result.content;
  console.log(
    `✔ Conteúdo válido: ${missions.length} missões, ${concepts.size} conceitos, ${npcs.size} NPCs.`,
  );
} else {
  console.error(`✖ ${result.issues.length} problema(s) no conteúdo:\n`);
  for (const issue of result.issues) console.error(`  ${issue.file}\n    ${issue.message}\n`);
  process.exit(1);
}
