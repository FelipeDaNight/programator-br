import { describe, expect, it } from 'vitest';
import { lex, wordText } from './lexer';

function words(input: string): string[][] {
  const result = lex(input);
  if (!result.ok) throw new Error(result.code);
  return result.pipeline.commands.map((c) => c.line.words.map(wordText));
}

describe('lex', () => {
  it('separa palavras e ignora espaços extras', () => {
    expect(words('  mv   a.log  logs/ ')).toEqual([['mv', 'a.log', 'logs/']]);
  });

  it('aspas simples, duplas e barra invertida', () => {
    expect(words(`echo 'a b' "c \\"d\\"" e\\ f`)).toEqual([['echo', 'a b', 'c "d"', 'e f']]);
  });

  it('marca caracteres entre aspas (não viram curinga)', () => {
    const result = lex(`ls '*.log' *.txt`);
    if (!result.ok) throw new Error();
    const [, quoted, bare] = result.pipeline.commands[0]?.line.words ?? [];
    expect(quoted?.every((c) => c.quoted)).toBe(true);
    expect(bare?.[0]).toEqual({ ch: '*', quoted: false });
  });

  it('; e && separam comandos', () => {
    const result = lex('cd logs && ls; pwd');
    if (!result.ok) throw new Error();
    expect(result.pipeline.commands.map((c) => c.op)).toEqual([null, '&&', ';']);
  });

  it('erros: aspas abertas, pipe/redirecionamento e separador sem comando', () => {
    expect(lex(`echo 'oi`)).toEqual({ ok: false, code: 'unclosed_quote', token: "'" });
    expect(lex('ls | grep x')).toMatchObject({ ok: false, code: 'unsupported_syntax', token: '|' });
    expect(lex('echo oi > a.txt')).toMatchObject({ code: 'unsupported_syntax', token: '>' });
    expect(lex('&& ls')).toMatchObject({ code: 'syntax_error' });
    expect(lex('ls &&')).toMatchObject({ code: 'syntax_error' });
    expect(lex(`echo '|' "a > b"`).ok).toBe(true);
  });
});
