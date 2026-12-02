/** Medidas do escritório, em metros. Origem no centro do piso. */
export const ROOM = {
  width: 12, // eixo X: de -6 a 6
  depth: 10, // eixo Z: de -5 a 5
  height: 3,
  wallThickness: 0.2,
} as const;

export const PALETTE = {
  floor: '#56606f',
  ceiling: '#eef0f2',
  wall: '#d9d4c7',
  wallAccent: '#3f6e8c',
  wood: '#a7774f',
  deskTop: '#cfc6b6',
  metal: '#6b7280',
  dark: '#1f2937',
  black: '#111827',
  screenOn: '#1d4ed8',
  screenOff: '#0f172a',
  chair: '#334155',
  sky: '#bfe3ff',
  plantPot: '#9a3412',
  leaves: '#15803d',
} as const;

/** Onde o jogador começa (no piso) e para onde olha (0 = -Z, em direção às mesas). */
export const SPAWN: [number, number, number] = [0, 0, 3.6];
export const SPAWN_YAW = 0;
