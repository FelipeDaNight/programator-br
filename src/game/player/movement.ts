/** Matemática pura do movimento em primeira pessoa (testável sem three.js). */

export interface MoveInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
}

export const NO_INPUT: MoveInput = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  run: false,
};

export const WALK_SPEED = 3.2; // m/s
export const RUN_SPEED = 5.5; // m/s
export const GRAVITY = -9.81; // m/s²
export const MAX_FALL_SPEED = -20; // m/s
/** Evita "teleporte" depois de a aba ficar em segundo plano. */
export const MAX_DELTA = 1 / 20; // s

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Deslocamento horizontal no plano XZ para este quadro.
 * `yaw` é a rotação da câmera em torno de Y (0 = olhando para -Z, como no three.js).
 * A diagonal não é mais rápida que andar reto.
 */
export function horizontalStep(input: MoveInput, yaw: number, delta: number): Vec2 {
  const ahead = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const side = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (ahead === 0 && side === 0) return { x: 0, z: 0 };

  const length = Math.hypot(ahead, side);
  const speed = (input.run ? RUN_SPEED : WALK_SPEED) * Math.min(delta, MAX_DELTA);
  const f = (ahead / length) * speed;
  const s = (side / length) * speed;

  // Frente = (-sin yaw, -cos yaw); direita = (cos yaw, -sin yaw).
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { x: -sin * f + cos * s, z: -cos * f - sin * s };
}

/** Velocidade vertical do próximo quadro (gravidade), zerada no chão. */
export function nextVerticalVelocity(current: number, grounded: boolean, delta: number): number {
  if (grounded) return 0;
  return Math.max(MAX_FALL_SPEED, current + GRAVITY * Math.min(delta, MAX_DELTA));
}

/** Associa `KeyboardEvent.code` à intenção de movimento (WASD e setas). */
export function applyKey(input: MoveInput, code: string, pressed: boolean): MoveInput {
  switch (code) {
    case 'KeyW':
    case 'ArrowUp':
      return { ...input, forward: pressed };
    case 'KeyS':
    case 'ArrowDown':
      return { ...input, backward: pressed };
    case 'KeyA':
    case 'ArrowLeft':
      return { ...input, left: pressed };
    case 'KeyD':
    case 'ArrowRight':
      return { ...input, right: pressed };
    case 'ShiftLeft':
    case 'ShiftRight':
      return { ...input, run: pressed };
    default:
      return input;
  }
}
