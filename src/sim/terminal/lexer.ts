/**
 * Lexer do shell: palavras, aspas, escapes e os separadores `;` e `&&`.
 * Pipes e redirecionamentos ainda não são suportados e geram erro claro.
 */

/** Um caractere de uma palavra, lembrando se veio entre aspas (não expande curinga). */
export interface WordChar {
  ch: string;
  quoted: boolean;
}

export type Word = WordChar[];

export interface CommandLine {
  words: Word[];
}

/** Sequência de comandos; `op` liga o comando ao anterior. */
export interface Pipeline {
  commands: { op: ';' | '&&' | null; line: CommandLine }[];
}

export type LexResult =
  | { ok: true; pipeline: Pipeline }
  | { ok: false; code: 'unclosed_quote' | 'unsupported_syntax' | 'syntax_error'; token: string };

const UNSUPPORTED = ['|', '>', '<', '`', '$(', '&'];

export function wordText(word: Word): string {
  return word.map((c) => c.ch).join('');
}

export function literalWord(text: string): Word {
  return Array.from(text).map((ch) => ({ ch, quoted: true }));
}

export function lex(input: string): LexResult {
  const commands: Pipeline['commands'] = [];
  let words: Word[] = [];
  let word: Word | null = null;
  // Em objeto para o TypeScript não estreitar o tipo (é alterado dentro de closures).
  const pending: { op: ';' | '&&' | null } = { op: null };

  const endWord = () => {
    if (word) words.push(word);
    word = null;
  };
  const push = (ch: string, quoted: boolean) => {
    (word ??= []).push({ ch, quoted });
  };
  const endCommand = (op: ';' | '&&' | null): LexResult | null => {
    endWord();
    if (words.length === 0) {
      // `; ls` ou `ls && && pwd`: separador sem comando antes.
      if (op !== null) return { ok: false, code: 'syntax_error', token: op };
      return null;
    }
    commands.push({ op: pending.op, line: { words } });
    words = [];
    pending.op = op;
    return null;
  };

  let i = 0;
  while (i < input.length) {
    const ch = input.charAt(i);
    const next = input.charAt(i + 1);

    if (ch === "'") {
      const close = input.indexOf("'", i + 1);
      if (close === -1) return { ok: false, code: 'unclosed_quote', token: "'" };
      word ??= [];
      for (const c of input.slice(i + 1, close)) push(c, true);
      i = close + 1;
      continue;
    }
    if (ch === '"') {
      word ??= [];
      let j = i + 1;
      for (; j < input.length && input.charAt(j) !== '"'; j++) {
        if (input.charAt(j) === '\\' && ['"', '\\', '$', '`'].includes(input.charAt(j + 1))) j++;
        push(input.charAt(j), true);
      }
      if (j >= input.length) return { ok: false, code: 'unclosed_quote', token: '"' };
      i = j + 1;
      continue;
    }
    if (ch === '\\') {
      if (i + 1 < input.length) push(next, true);
      i += 2;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      endWord();
      i++;
      continue;
    }
    if (ch === ';') {
      const error = endCommand(';');
      if (error) return error;
      i++;
      continue;
    }
    if (ch === '&' && next === '&') {
      const error = endCommand('&&');
      if (error) return error;
      i += 2;
      continue;
    }
    const unsupported = UNSUPPORTED.find((token) => input.startsWith(token, i));
    if (unsupported) return { ok: false, code: 'unsupported_syntax', token: unsupported };

    push(ch, false);
    i++;
  }

  endWord();
  if (words.length > 0) commands.push({ op: pending.op, line: { words } });
  else if (pending.op === '&&') return { ok: false, code: 'syntax_error', token: '&&' };
  return { ok: true, pipeline: { commands } };
}
