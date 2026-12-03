/**
 * Monaco só com o que o jogo usa: a API do editor, a linguagem Python e
 * alguns recursos (sem as outras ~80 linguagens nem os serviços de TS/JSON).
 */
import * as monaco from 'monaco-editor/editor/editor.api';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/comment/register';
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/folding/register';
import 'monaco-editor/features/indentation/register';
import 'monaco-editor/features/linesOperations/register';
import 'monaco-editor/features/wordHighlighter/register';
import 'monaco-editor/languages/definitions/python/register';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

/**
 * Tema escuro do jogo: o vs-dark com comentários mais claros (#6A9955, o verde
 * do VS Code). O original (#608B4E) fica abaixo do contraste mínimo (4,5:1).
 */
export const EDITOR_THEME = 'plantao-dark';
monaco.editor.defineTheme(EDITOR_THEME, {
  base: 'vs-dark',
  inherit: true,
  rules: [{ token: 'comment', foreground: '6A9955' }],
  colors: {},
});

export { monaco };
