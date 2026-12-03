import { describe, expect, it } from 'vitest';
import {
  acceptsWorldInput,
  initialGameMode,
  isFocusMode,
  transition,
  type GameMode,
} from './gameMachine';

describe('gameMachine', () => {
  it('começa pausado, sem aceitar controles do mundo', () => {
    expect(initialGameMode).toEqual({ kind: 'paused' });
    expect(acceptsWorldInput(initialGameMode)).toBe(false);
  });

  it('pointer lock concedido → explorando; solto (ESC) → pausado', () => {
    const exploring = transition(initialGameMode, { type: 'POINTER_LOCKED' });
    expect(exploring).toEqual({ kind: 'exploring' });
    expect(acceptsWorldInput(exploring)).toBe(true);
    expect(transition(exploring, { type: 'POINTER_UNLOCKED' })).toEqual({ kind: 'paused' });
  });

  it('eventos repetidos não mudam o estado', () => {
    expect(transition({ kind: 'paused' }, { type: 'POINTER_UNLOCKED' })).toEqual({
      kind: 'paused',
    });
    expect(transition({ kind: 'exploring' }, { type: 'POINTER_LOCKED' })).toEqual({
      kind: 'exploring',
    });
  });
});

describe('modo focado', () => {
  const focus = { targetId: 'workstation-main', station: 'workstation', missionId: null } as const;
  const enter = (mode: GameMode) => transition(mode, { type: 'FOCUS', focus });

  it('explorando → entrando → focado → saindo → explorando', () => {
    const entering = enter({ kind: 'exploring' });
    expect(entering).toEqual({ kind: 'entering_focus', focus });
    expect(acceptsWorldInput(entering)).toBe(false);

    const focused = transition(entering, { type: 'CAMERA_ARRIVED', pointerLocked: false });
    expect(focused).toEqual({ kind: 'focused', focus });

    const exiting = transition(focused, { type: 'EXIT_FOCUS' });
    expect(exiting).toEqual({ kind: 'exiting_focus', focus });
    expect(transition(exiting, { type: 'CAMERA_ARRIVED', pointerLocked: true })).toEqual({
      kind: 'exploring',
    });
  });

  it('soltar o pointer lock no foco é esperado e não pausa', () => {
    for (const mode of [
      enter({ kind: 'exploring' }),
      { kind: 'focused', focus } as const,
      { kind: 'exiting_focus', focus } as const,
    ]) {
      expect(transition(mode, { type: 'POINTER_UNLOCKED' })).toBe(mode);
      expect(transition(mode, { type: 'POINTER_LOCKED' })).toBe(mode);
    }
  });

  it('sem o mouse capturado ao terminar de sair, cai na pausa', () => {
    const exiting: GameMode = { kind: 'exiting_focus', focus };
    expect(transition(exiting, { type: 'CAMERA_ARRIVED', pointerLocked: false })).toEqual({
      kind: 'paused',
    });
  });

  it('dá para desistir no meio da entrada', () => {
    expect(transition(enter({ kind: 'exploring' }), { type: 'EXIT_FOCUS' })).toEqual({
      kind: 'exiting_focus',
      focus,
    });
  });

  it('só entra no foco explorando', () => {
    expect(enter({ kind: 'paused' })).toEqual({ kind: 'paused' });
    const focused: GameMode = { kind: 'focused', focus };
    expect(enter(focused)).toBe(focused);
  });

  it('eventos fora de hora não mudam nada', () => {
    const exploring: GameMode = { kind: 'exploring' };
    expect(transition(exploring, { type: 'EXIT_FOCUS' })).toBe(exploring);
    expect(transition(exploring, { type: 'CAMERA_ARRIVED', pointerLocked: true })).toBe(exploring);
    const focused: GameMode = { kind: 'focused', focus };
    expect(transition(focused, { type: 'CAMERA_ARRIVED', pointerLocked: false })).toBe(focused);
  });

  it('isFocusMode', () => {
    expect(isFocusMode({ kind: 'exploring' })).toBe(false);
    expect(isFocusMode({ kind: 'paused' })).toBe(false);
    expect(isFocusMode({ kind: 'focused', focus })).toBe(true);
  });
});
