/** Editor de código (Monaco). Carregado sob demanda: importe com React.lazy. */
import Editor, { loader } from '@monaco-editor/react';
import { useLayoutEffect, useRef } from 'react';
import { monaco } from './monaco';

// Usa o Monaco do bundle em vez de baixar de uma CDN.
loader.config({ monaco });

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Ctrl+Enter (Cmd+Enter no Mac). */
  onRun?: () => void;
  readOnly?: boolean;
}

export default function CodeEditor({ value, onChange, onRun, readOnly = false }: CodeEditorProps) {
  // O atalho é registrado uma vez; o ref aponta sempre para a função atual.
  const runRef = useRef(onRun);
  useLayoutEffect(() => {
    runRef.current = onRun;
  }, [onRun]);

  return (
    <Editor
      language="python"
      theme="vs-dark"
      value={value}
      onChange={(next) => {
        onChange(next ?? '');
      }}
      onMount={(editor) => {
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
          runRef.current?.();
        });
        editor.focus();
      }}
      loading="Carregando o editor..."
      options={{
        readOnly,
        fontSize: 15,
        tabSize: 4,
        insertSpaces: true,
        detectIndentation: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: 'on',
        // Mostra os espaços (como pontinhos): indentação é metade do Python.
        renderWhitespace: 'boundary',
        guides: { indentation: true },
      }}
    />
  );
}
