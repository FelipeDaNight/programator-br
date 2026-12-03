import { validateContent, type ContentResult, type RawContent } from './validateContent';

/**
 * Conteúdo embutido no bundle via `import.meta.glob` (Vite/Vitest).
 * Adicionar um JSON em /content basta para ele entrar no jogo.
 */
const stripLeadingSlash = (files: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(files).map(([path, data]) => [path.replace(/^\//, ''), data]));

const missions = import.meta.glob('/content/missions/**/*.json', {
  eager: true,
  import: 'default',
});
const concepts = import.meta.glob('/content/concepts/*.json', { eager: true, import: 'default' });
const npcs = import.meta.glob('/content/npcs/*.json', { eager: true, import: 'default' });
const balance = import.meta.glob('/content/balance.json', { eager: true, import: 'default' });
const ranks = import.meta.glob('/content/ranks.json', { eager: true, import: 'default' });
const sandbox = import.meta.glob('/content/sandbox.json', { eager: true, import: 'default' });
const errors = import.meta.glob('/content/errors/*.json', { eager: true, import: 'default' });

export function collectBundledContent(): RawContent {
  return {
    missions: stripLeadingSlash(missions),
    concepts: stripLeadingSlash(concepts),
    npcs: stripLeadingSlash(npcs),
    balance: { file: 'content/balance.json', data: balance['/content/balance.json'] },
    ranks: { file: 'content/ranks.json', data: ranks['/content/ranks.json'] },
    errors: stripLeadingSlash(errors),
    sandbox: { file: 'content/sandbox.json', data: sandbox['/content/sandbox.json'] },
  };
}

let cached: ContentResult | null = null;

/** Valida uma vez e memoriza. Nunca lança: erros voltam em `issues`. */
export function getBundledContent(): ContentResult {
  cached ??= validateContent(collectBundledContent());
  return cached;
}
