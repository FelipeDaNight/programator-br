import { describe, expect, it } from 'vitest';
import type { Shortcut } from './saveSpecs';
import { defaultSettings } from './saveSpecs';
import { formatShortcut, isModifierOnly, shortcutFromEvent, shortcutProblem } from './shortcuts';

const key = (code: string, mods: Partial<Omit<Shortcut, 'code'>> = {}): Shortcut => ({
  code,
  altKey: false,
  ctrlKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
});

describe('atalhos', () => {
  it('formata para exibir', () => {
    expect(formatShortcut(defaultSettings().exitFocusShortcut)).toBe('Alt+Q');
    expect(formatShortcut(key('Digit1', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+1');
    expect(formatShortcut(key('F2'))).toBe('F2');
    expect(formatShortcut(key('Period', { metaKey: true }))).toBe('Cmd+.');
  });

  it('o padrão (Alt+Q) é aceito', () => {
    expect(shortcutProblem(defaultSettings().exitFocusShortcut)).toBeNull();
    expect(shortcutProblem(key('KeyE', { ctrlKey: true, altKey: true }))).toBeNull();
    expect(shortcutProblem(key('F2'))).toBeNull();
  });

  it('recusa tecla sozinha (seria digitada) e o Esc (é do editor)', () => {
    expect(shortcutProblem(key('KeyQ'))).toContain('seria digitado');
    expect(shortcutProblem(key('KeyQ', { shiftKey: true }))).toContain('seria digitado');
    expect(shortcutProblem(key('Escape', { altKey: true }))).toContain('Esc');
  });

  it('recusa atalhos que o navegador, o sistema ou o editor já usam', () => {
    expect(shortcutProblem(key('KeyQ', { ctrlKey: true }))).toContain('navegador não deixa');
    expect(shortcutProblem(key('KeyW', { metaKey: true }))).toContain('navegador não deixa');
    expect(shortcutProblem(key('KeyC', { ctrlKey: true }))).toContain('terminal ou no editor');
    expect(shortcutProblem(key('F4', { altKey: true }))).toContain('sistema operacional');
    expect(shortcutProblem(key('F5'))).toContain('recarrega');
    expect(shortcutProblem(key('F3'))).toContain('FPS');
  });

  it('modificador sozinho ainda não é atalho', () => {
    expect(isModifierOnly('AltLeft')).toBe(true);
    expect(isModifierOnly('KeyQ')).toBe(false);
  });

  it('lê o atalho de um evento de teclado', () => {
    const event = { code: 'KeyQ', altKey: true, ctrlKey: false, shiftKey: false, metaKey: false };
    expect(shortcutFromEvent(event)).toEqual(defaultSettings().exitFocusShortcut);
  });
});
