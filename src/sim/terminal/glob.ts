/**
 * Expansão de curingas (`*`, `?`, `[abc]`) como no bash:
 * - só caracteres fora de aspas são curingas;
 * - `*` e `?` não casam com o "." inicial (arquivos ocultos);
 * - sem nenhuma correspondência, a palavra segue literal (o comando reclama depois).
 */
import { resolvePath } from './path';
import { exists, isDir, listDir, type Vfs } from './vfs';
import type { Word, WordChar } from './lexer';

export function hasGlob(word: Word): boolean {
  return word.some((c) => !c.quoted && (c.ch === '*' || c.ch === '?' || c.ch === '['));
}

function escapeRegex(ch: string): string {
  return /[\\^$.*+?()[\]{}|/]/.test(ch) ? `\\${ch}` : ch;
}

/** Regex de um segmento (sem "/"). */
function segmentRegex(chars: WordChar[]): RegExp {
  let source = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!c) continue;
    if (!c.quoted && c.ch === '*') source += '[^/]*';
    else if (!c.quoted && c.ch === '?') source += '[^/]';
    else if (!c.quoted && c.ch === '[') {
      const close = chars.findIndex((d, j) => j > i + 1 && !d.quoted && d.ch === ']');
      if (close === -1) {
        source += '\\[';
      } else {
        let set = chars
          .slice(i + 1, close)
          .map((d) => d.ch)
          .join('');
        if (set.startsWith('!')) set = '^' + set.slice(1);
        source += `[${set.replace(/\\/g, '\\\\')}]`;
        i = close;
      }
    } else source += escapeRegex(c.ch);
  }
  return new RegExp(`^${source}$`);
}

function splitSegments(word: Word): WordChar[][] {
  const out: WordChar[][] = [[]];
  for (const c of word) {
    if (c.ch === '/') out.push([]);
    else out[out.length - 1]?.push(c);
  }
  return out;
}

/**
 * Expande uma palavra com curingas. Devolve os caminhos no MESMO formato em que
 * foram escritos (relativos continuam relativos), em ordem alfabética.
 */
export function expandGlob(vfs: Vfs, cwd: string, home: string, word: Word): string[] {
  const text = word.map((c) => c.ch).join('');
  const absolute = text.startsWith('/');
  const parts = splitSegments(word);
  if (absolute) parts.shift();

  // Cada candidato: [texto como o usuário escreveu, caminho absoluto resolvido].
  let candidates: [string, string][] = [[absolute ? '/' : '', absolute ? '/' : cwd]];

  parts.forEach((segment, index) => {
    const isLast = index === parts.length - 1;
    const segText = segment.map((c) => c.ch).join('');
    const next: [string, string][] = [];
    for (const [shown, resolved] of candidates) {
      const prefix = shown === '' || shown.endsWith('/') ? shown : `${shown}/`;
      if (!hasGlob(segment)) {
        next.push([prefix + segText, resolvePath(resolved, segText || '.', home)]);
        continue;
      }
      const regex = segmentRegex(segment);
      const showHidden = segment[0]?.ch === '.';
      for (const name of listDir(vfs, resolved) ?? []) {
        if (name.startsWith('.') && !showHidden) continue;
        if (!regex.test(name)) continue;
        const childResolved = resolvePath(resolved, name, home);
        // Segmentos intermediários precisam ser pastas.
        if (!isLast && !isDir(vfs, childResolved)) continue;
        next.push([prefix + name, childResolved]);
      }
    }
    candidates = next;
  });

  // Como no bash, só entram caminhos que existem (segmentos literais depois de um curinga
  // também precisam existir: `*/a.txt` não inventa `logs/a.txt`).
  return candidates
    .filter(([, resolved]) => exists(vfs, resolved))
    .map(([shown]) => shown)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Caminhos existentes que casam com um padrão absoluto (usado pelos validadores). */
export function matchAbsolute(vfs: Vfs, pattern: string): string[] {
  const word: Word = Array.from(pattern).map((ch) => ({ ch, quoted: false }));
  return expandGlob(vfs, '/', '/', word);
}
