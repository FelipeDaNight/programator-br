/** Olhar com o mouse (yaw/pitch), sem three.js. */

/** Radianos por pixel com sensibilidade 1. */
export const BASE_LOOK_SPEED = 0.0022;
/** Limite do olhar para cima/baixo (um pouco menos que 90°, evita virar de cabeça para baixo). */
export const MAX_PITCH = Math.PI / 2 - 0.05;

export interface Look {
  yaw: number;
  pitch: number;
}

export function applyMouseDelta(
  look: Look,
  movementX: number,
  movementY: number,
  sensitivity: number,
): Look {
  const k = BASE_LOOK_SPEED * sensitivity;
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, look.pitch - movementY * k));
  // Mantém o yaw em [-π, π) para não crescer sem limite.
  let yaw = look.yaw - movementX * k;
  yaw = ((((yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return { yaw, pitch };
}
