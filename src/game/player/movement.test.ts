import { describe, expect, it } from 'vitest';
import { applyMouseDelta, MAX_PITCH } from './look';
import {
  applyKey,
  horizontalStep,
  MAX_DELTA,
  NO_INPUT,
  nextVerticalVelocity,
  RUN_SPEED,
  WALK_SPEED,
} from './movement';

const dt = 1 / 60;

describe('horizontalStep', () => {
  it('parado quando nenhuma tecla está pressionada', () => {
    expect(horizontalStep(NO_INPUT, 0, dt)).toEqual({ x: 0, z: 0 });
  });

  it('W com yaw 0 anda para -Z (para frente no three.js)', () => {
    const step = horizontalStep({ ...NO_INPUT, forward: true }, 0, dt);
    expect(step.x).toBeCloseTo(0);
    expect(step.z).toBeCloseTo(-WALK_SPEED * dt);
  });

  it('D com yaw 0 anda para +X', () => {
    const step = horizontalStep({ ...NO_INPUT, right: true }, 0, dt);
    expect(step.x).toBeCloseTo(WALK_SPEED * dt);
    expect(step.z).toBeCloseTo(0);
  });

  it('W virado 90° para a esquerda (yaw = π/2) anda para -X', () => {
    const step = horizontalStep({ ...NO_INPUT, forward: true }, Math.PI / 2, dt);
    expect(step.x).toBeCloseTo(-WALK_SPEED * dt);
    expect(step.z).toBeCloseTo(0);
  });

  it('diagonal não é mais rápida que andar reto', () => {
    const step = horizontalStep({ ...NO_INPUT, forward: true, right: true }, 0.7, dt);
    expect(Math.hypot(step.x, step.z)).toBeCloseTo(WALK_SPEED * dt);
  });

  it('Shift corre; teclas opostas se anulam', () => {
    const run = horizontalStep({ ...NO_INPUT, forward: true, run: true }, 0, dt);
    expect(Math.hypot(run.x, run.z)).toBeCloseTo(RUN_SPEED * dt);
    expect(horizontalStep({ ...NO_INPUT, forward: true, backward: true }, 0, dt)).toEqual({
      x: 0,
      z: 0,
    });
  });

  it('limita o delta (aba em segundo plano não teleporta o jogador)', () => {
    const step = horizontalStep({ ...NO_INPUT, forward: true }, 0, 5);
    expect(Math.abs(step.z)).toBeCloseTo(WALK_SPEED * MAX_DELTA);
  });
});

describe('nextVerticalVelocity', () => {
  it('zera no chão e acelera para baixo no ar, com limite', () => {
    expect(nextVerticalVelocity(-3, true, dt)).toBe(0);
    expect(nextVerticalVelocity(0, false, dt)).toBeLessThan(0);
    expect(nextVerticalVelocity(-100, false, dt)).toBe(-20);
  });
});

describe('applyKey', () => {
  it('usa event.code (WASD e setas) e ignora outras teclas', () => {
    let input = applyKey(NO_INPUT, 'KeyW', true);
    input = applyKey(input, 'ArrowLeft', true);
    input = applyKey(input, 'ShiftLeft', true);
    expect(input).toEqual({ ...NO_INPUT, forward: true, left: true, run: true });
    expect(applyKey(input, 'KeyW', false).forward).toBe(false);
    expect(applyKey(input, 'KeyE', true)).toBe(input);
  });
});

describe('applyMouseDelta', () => {
  it('mouse para a direita gira para a direita (yaw diminui)', () => {
    expect(applyMouseDelta({ yaw: 0, pitch: 0 }, 100, 0, 1).yaw).toBeLessThan(0);
  });

  it('sensibilidade multiplica o giro', () => {
    const slow = applyMouseDelta({ yaw: 0, pitch: 0 }, 10, 0, 1).yaw;
    const fast = applyMouseDelta({ yaw: 0, pitch: 0 }, 10, 0, 2).yaw;
    expect(fast).toBeCloseTo(slow * 2);
  });

  it('limita o olhar para cima e para baixo', () => {
    expect(applyMouseDelta({ yaw: 0, pitch: 0 }, 0, -100_000, 1).pitch).toBe(MAX_PITCH);
    expect(applyMouseDelta({ yaw: 0, pitch: 0 }, 0, 100_000, 1).pitch).toBe(-MAX_PITCH);
  });

  it('mantém o yaw entre -π e π', () => {
    const { yaw } = applyMouseDelta({ yaw: 0, pitch: 0 }, -100_000, 0, 1);
    expect(yaw).toBeGreaterThanOrEqual(-Math.PI);
    expect(yaw).toBeLessThan(Math.PI);
  });
});
