import { z } from 'zod';
import type { Progress } from './progression';
import type { SaveSpec } from './save';

/** Especificações dos saves do jogo. Mudou o formato? Suba a versão e adicione uma migração. */

const progressSchema: z.ZodType<Progress> = z.object({
  completed: z.record(
    z.string(),
    z.object({
      xp: z.number().int().nonnegative(),
      hintsUsed: z.number().int().nonnegative(),
      completedAt: z.string(),
    }),
  ),
});

export const progressSaveSpec: SaveSpec<Progress> = {
  key: 'plantao-de-ti.progress',
  version: 1,
  schema: progressSchema,
  createDefault: () => ({ completed: {} }),
  migrations: {},
};

export interface Shortcut {
  /** `KeyboardEvent.code`: independe do layout e do Option do Mac. */
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export interface Settings {
  /** Multiplicador da sensibilidade do mouse. */
  mouseSensitivity: number;
  /** Campo de visão vertical, em graus. */
  fov: number;
  exitFocusShortcut: Shortcut;
  /** Volume dos efeitos sonoros, de 0 (mudo) a 1. */
  volume: number;
}

export const SETTINGS_LIMITS = {
  mouseSensitivity: { min: 0.1, max: 3 },
  fov: { min: 60, max: 100 },
  volume: { min: 0, max: 1 },
} as const;

const DEFAULT_VOLUME = 0.5;

export const defaultSettings = (): Settings => ({
  mouseSensitivity: 1,
  fov: 75,
  exitFocusShortcut: {
    code: 'KeyQ',
    altKey: true,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
  },
  volume: DEFAULT_VOLUME,
});

const settingsSchema: z.ZodType<Settings> = z.object({
  mouseSensitivity: z
    .number()
    .min(SETTINGS_LIMITS.mouseSensitivity.min)
    .max(SETTINGS_LIMITS.mouseSensitivity.max),
  fov: z.number().min(SETTINGS_LIMITS.fov.min).max(SETTINGS_LIMITS.fov.max),
  exitFocusShortcut: z.object({
    code: z.string().min(1),
    altKey: z.boolean(),
    ctrlKey: z.boolean(),
    shiftKey: z.boolean(),
    metaKey: z.boolean(),
  }),
  volume: z.number().min(SETTINGS_LIMITS.volume.min).max(SETTINGS_LIMITS.volume.max),
});

export const settingsSaveSpec: SaveSpec<Settings> = {
  key: 'plantao-de-ti.settings',
  version: 2,
  schema: settingsSchema,
  createDefault: defaultSettings,
  migrations: {
    // v2: efeitos sonoros (Etapa 11).
    1: (data) => ({ ...(data as object), volume: DEFAULT_VOLUME }),
  },
};

/** O evento corresponde ao atalho? (compara `code`, não `key`). */
export function matchesShortcut(
  event: Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey'>,
  shortcut: Shortcut,
): boolean {
  return (
    event.code === shortcut.code &&
    event.altKey === shortcut.altKey &&
    event.ctrlKey === shortcut.ctrlKey &&
    event.shiftKey === shortcut.shiftKey &&
    event.metaKey === shortcut.metaKey
  );
}
