import type { FocusAnchor } from '../office/layout';

type Vec3 = [number, number, number];

/** Duração da ida e da volta da câmera, em segundos. */
export const FOCUS_SECONDS = 0.4;

/** Suaviza o começo e o fim do movimento (cúbica). */
export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
}

/**
 * Onde pôr a câmera para a superfície ocupar a altura da tela.
 * Depende do FOV (configurável): com FOV maior a câmera chega mais perto.
 */
export function anchorViewpoint(
  anchor: FocusAnchor,
  fovDegrees: number,
): { position: Vec3; lookAt: Vec3 } {
  const halfFov = (fovDegrees * Math.PI) / 360;
  const distance = anchor.height / 2 / Math.tan(halfFov);
  const [cx, cy, cz] = anchor.center;
  const [nx, ny, nz] = anchor.normal;
  return {
    position: [cx + nx * distance, cy + ny * distance, cz + nz * distance],
    lookAt: anchor.center,
  };
}
