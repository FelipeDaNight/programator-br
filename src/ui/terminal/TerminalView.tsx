/**
 * Terminal na tela. Só desenha e lê o teclado: toda a lógica está na
 * TerminalSession (src/sim/terminal). Trocar por xterm.js no futuro não
 * muda nada fora deste arquivo.
 */
import {
  formatPrompt,
  type OutputLine,
  type TerminalError,
  type TerminalSession,
} from '@sim/terminal';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { RichText } from '../RichText';

export interface TerminalViewProps {
  session: TerminalSession;
  /** Explicação em português de um erro (linhas exibidas logo abaixo dele). */
  explain?: (error: TerminalError) => readonly string[];
  /** Texto mostrado ao abrir. */
  welcome?: readonly string[];
  autoFocus?: boolean;
  /**
   * A tela está visível? Ao voltar a ficar visível (ex.: o jogador voltou ao
   * computador), o cursor volta para a linha de comando.
   */
  active?: boolean;
  /** Chamado depois de cada comando. */
  onCommand?: (input: string) => void;
}

type Row =
  | { id: number; kind: 'input'; prompt: string; text: string }
  | { id: number; kind: 'output'; line: OutputLine }
  | { id: number; kind: 'explain' | 'info'; text: string };

type NewRow = Row extends infer R ? (R extends Row ? Omit<R, 'id'> : never) : never;

/** Linhas guardadas na tela; as mais antigas saem. */
const MAX_ROWS = 500;

const DEFAULT_WELCOME = [
  'Digite `ajuda` para ver os comandos. Tab completa nomes; ↑ e ↓ repetem comandos.',
];

export function TerminalView({
  session,
  explain,
  welcome = DEFAULT_WELCOME,
  autoFocus = true,
  active = true,
  onCommand,
}: TerminalViewProps) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const prompt = formatPrompt(state);

  const nextId = useRef(0);
  const makeRows = (rows: readonly NewRow[]): Row[] =>
    rows.map((row) => ({ ...row, id: (nextId.current += 1) }));

  const [rows, setRows] = useState<Row[]>(() =>
    welcome.map((text, i) => ({ id: -1 - i, kind: 'info', text })),
  );
  const [input, setInput] = useState('');
  /** Posição no histórico ao usar ↑/↓ (null = editando uma linha nova). */
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const draft = useRef('');
  const pendingCursor = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const append = (newRows: readonly NewRow[], replace = false) => {
    const created = makeRows(newRows);
    setRows((current) => (replace ? created : [...current, ...created]).slice(-MAX_ROWS));
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [rows]);

  useEffect(() => {
    if (active && autoFocus) inputRef.current?.focus();
  }, [active, autoFocus]);

  useLayoutEffect(() => {
    const cursor = pendingCursor.current;
    if (cursor !== null) {
      inputRef.current?.setSelectionRange(cursor, cursor);
      pendingCursor.current = null;
    }
  }, [input]);

  const setInputAt = (value: string, cursor = value.length) => {
    pendingCursor.current = cursor;
    setInput(value);
  };

  const run = () => {
    const typed = input;
    const echo: NewRow = { kind: 'input', prompt, text: typed };
    const result = session.execute(typed);
    const output: NewRow[] = result.lines.flatMap((line): NewRow[] => [
      { kind: 'output', line },
      ...(line.error && explain
        ? explain(line.error).map((text): NewRow => ({ kind: 'explain', text }))
        : []),
    ]);
    if (result.clear) append(output, true);
    else append([echo, ...output]);
    setInput('');
    setHistoryIndex(null);
    onCommand?.(typed);
  };

  const browseHistory = (direction: -1 | 1) => {
    const history = session.inputHistory();
    if (history.length === 0) return;
    const current = historyIndex ?? history.length;
    if (historyIndex === null) draft.current = input;
    const next = Math.min(history.length, Math.max(0, current + direction));
    if (next === history.length) {
      setHistoryIndex(null);
      setInputAt(draft.current);
    } else {
      setHistoryIndex(next);
      setInputAt(history[next] ?? '');
    }
  };

  const completeInput = (cursor: number) => {
    const result = session.complete(input, cursor);
    // Diferente do bash, já lista as opções no primeiro Tab: ajuda quem está aprendendo.
    if (result.candidates.length > 1) {
      append([
        { kind: 'input', prompt, text: input },
        { kind: 'info', text: result.candidates.join('  ') },
      ]);
    }
    if (result.input !== input) setInputAt(result.input, result.cursor);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const el = event.currentTarget;
    if (event.key === 'Enter') {
      event.preventDefault();
      run();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      browseHistory(event.key === 'ArrowUp' ? -1 : 1);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      completeInput(el.selectionStart ?? input.length);
    } else if (event.ctrlKey && event.code === 'KeyL') {
      event.preventDefault();
      setRows([]);
    } else if (event.ctrlKey && event.code === 'KeyC' && el.selectionStart === el.selectionEnd) {
      // Sem texto selecionado, Ctrl+C cancela a linha (como no bash); com seleção, copia.
      event.preventDefault();
      append([{ kind: 'input', prompt, text: `${input}^C` }]);
      setInput('');
      setHistoryIndex(null);
    }
  };

  const focusInput = () => {
    // Não rouba o foco de quem está selecionando texto para copiar.
    if (window.getSelection()?.toString() === '') inputRef.current?.focus();
  };

  return (
    <div className="terminal" onMouseUp={focusInput} role="presentation">
      <div className="terminal-scroll" ref={scrollRef} role="log" aria-live="polite">
        {rows.map((row) => (
          <RowView key={row.id} row={row} />
        ))}
        <div className="terminal-line terminal-current">
          <span className="terminal-prompt">{prompt}</span>{' '}
          <input
            ref={inputRef}
            className="terminal-input"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
            }}
            onKeyDown={onKeyDown}
            autoFocus={autoFocus}
            aria-label="Linha de comando"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
          />
        </div>
      </div>
    </div>
  );
}

function RowView({ row }: { row: Row }) {
  switch (row.kind) {
    case 'input':
      return (
        <div className="terminal-line">
          <span className="terminal-prompt">{row.prompt}</span> {row.text}
        </div>
      );
    case 'explain':
      return (
        <div className="terminal-line terminal-explain">
          ↳ <RichText text={row.text} />
        </div>
      );
    case 'info':
      return (
        <div className="terminal-line terminal-info">
          <RichText text={row.text} />
        </div>
      );
    case 'output': {
      const { line } = row;
      const cls = `terminal-line${line.stream === 'stderr' ? ' terminal-stderr' : ''}`;
      if (!line.spans) return <div className={cls}>{line.text}</div>;
      return (
        <div className={cls}>
          {line.spans.map((span, i) => (
            <span key={i} className={span.style ? `terminal-${span.style}` : undefined}>
              {span.text}
            </span>
          ))}
        </div>
      );
    }
  }
}
