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

type Vec3 = [number, number, number];

/** Centro (no piso) de cada mesa e do rack. */
export const PLACES = {
  myDesk: [-2.2, 0, -1.6] as Vec3,
  ritaDesk: [0, 0, -1.6] as Vec3,
  spareDesk: [2.2, 0, -1.6] as Vec3,
  rack: [5.2, 0, -4.4] as Vec3,
};

/** Superfície que a câmera enquadra no modo focado. */
export interface FocusAnchor {
  /** Centro da superfície. */
  center: Vec3;
  /** Direção (unitária) para onde a superfície olha; a câmera fica desse lado. */
  normal: Vec3;
  /** Altura a enquadrar, em metros (um pouco menor que a real, para a tela encher a vista). */
  height: number;
}

/** Âncoras por id do objeto interativo. Medidas batem com Computer e NetworkRack. */
export const FOCUS_ANCHORS: Readonly<Record<string, FocusAnchor>> = {
  'workstation-main': {
    // Tela do monitor: 0,36 m acima do tampo (0,75 m), frente a 0,175 m do centro da mesa.
    center: [PLACES.myDesk[0], 1.11, PLACES.myDesk[2] - 0.174],
    normal: [0, 0, 1],
    height: 0.3,
  },
  'rack-main': {
    // Frente do rack (0,45 m do centro), enquadrando os equipamentos.
    center: [PLACES.rack[0], 0.95, PLACES.rack[2] + 0.452],
    normal: [0, 0, 1],
    height: 1.35,
  },
};
