import { describe, expect, it } from 'vitest';
import { acceptsWorldInput, initialGameMode, transition } from './gameMachine';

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
