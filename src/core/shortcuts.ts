import type { Shortcut } from './saveSpecs';

/**
 * Atalhos configuráveis (por enquanto só o de sair do modo focado).
 * Sempre por `KeyboardEvent.code`: independe do layout (ABNT2, US) e do Option do Mac.
 */

type KeyEventLike = Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey'>;

const MODIFIER_CODES = new Set([
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
]);

/** Só um modificador apertado (ainda esperando a tecla principal)? */
export const isModifierOnly = (code: string): boolean => MODIFIER_CODES.has(code);

export function shortcutFromEvent(event: KeyEventLike): Shortcut {
  return {
    code: event.code,
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    metaKey: event.metaKey,
  };
}

/** Nome da tecla para exibir: KeyQ → Q, Digit1 → 1, F2 → F2. */
export function keyLabel(code: string): string {
  const key = /^Key([A-Z])$/.exec(code) ?? /^Digit(\d)$/.exec(code) ?? /^Numpad(\d)$/.exec(code);
  if (key?.[1]) return key[1];
  const named: Record<string, string> = {
    Space: 'Espaço',
    Enter: 'Enter',
    Backspace: 'Backspace',
    Tab: 'Tab',
    Escape: 'Esc',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Minus: '-',
    Equal: '=',
    Comma: ',',
    Period: '.',
  };
  return named[code] ?? code;
}

/** "Alt+Q", "Ctrl+Shift+F2"... */
export function formatShortcut(shortcut: Shortcut): string {
  return [
    shortcut.ctrlKey && 'Ctrl',
    shortcut.altKey && 'Alt',
    shortcut.shiftKey && 'Shift',
    shortcut.metaKey && 'Cmd',
    keyLabel(shortcut.code),
  ]
    .filter(Boolean)
    .join('+');
}

const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;

/** Teclas de função que o navegador ou o jogo já usam. */
const RESERVED_FUNCTION_KEYS: Record<string, string> = {
  F3: 'o F3 mostra o FPS',
  F5: 'o F5 recarrega a página',
  F11: 'o F11 liga a tela cheia',
  F12: 'o F12 abre as ferramentas do navegador',
};

/** Ctrl/Cmd + tecla que o navegador não deixa a página interceptar. */
const BROWSER_RESERVED = new Set(['KeyW', 'KeyT', 'KeyN', 'KeyQ', 'Tab']);

/** Ctrl/Cmd + tecla já usada no terminal ou no editor. */
const EDITING_KEYS = new Set([
  'KeyA',
  'KeyC',
  'KeyV',
  'KeyX',
  'KeyZ',
  'KeyY',
  'KeyL',
  'KeyF',
  'Slash',
  'Enter',
]);

/**
 * Por que este atalho não serve? (null = serve.)
 * Uma tecla sozinha seria digitada no terminal e no editor; ESC é do editor.
 */
export function shortcutProblem(shortcut: Shortcut): string | null {
  const name = formatShortcut(shortcut);
  if (shortcut.code === 'Escape') {
    return 'O Esc já fecha sugestões no editor. Escolha outra combinação.';
  }
  if (shortcut.altKey && (shortcut.code === 'Tab' || shortcut.code === 'F4')) {
    return `${name} é do sistema operacional.`;
  }
  if (FUNCTION_KEY.test(shortcut.code)) {
    const reserved = RESERVED_FUNCTION_KEYS[shortcut.code];
    return reserved ? `Não dá para usar ${shortcut.code}: ${reserved}.` : null;
  }
  const command = shortcut.ctrlKey || shortcut.metaKey;
  if (!command && !shortcut.altKey) {
    return `${name} seria digitado no terminal e no editor. Use junto com Alt ou Ctrl.`;
  }
  if (command && BROWSER_RESERVED.has(shortcut.code)) {
    return `O navegador não deixa o jogo usar ${name} (ele fecharia ou abriria abas/janelas).`;
  }
  if (command && EDITING_KEYS.has(shortcut.code)) {
    return `${name} já é usado no terminal ou no editor.`;
  }
  return null;
}
