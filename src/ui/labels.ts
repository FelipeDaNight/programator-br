import type { Stage, Track } from '@core/content/schemas';

/** Rótulos em português para valores do conteúdo. */
export const TRACK_LABEL: Record<Track, string> = {
  terminal: 'Terminal',
  python: 'Python',
  network: 'Rede',
  sql: 'Banco de dados',
  hardware: 'Suporte e hardware',
};

export const STAGE_LABEL: Record<Stage, string> = {
  demo: 'Demonstração',
  guided: 'Prática guiada',
  challenge: 'Chamado',
};

/** Ordem de apresentação das trilhas. */
export const TRACK_ORDER: readonly Track[] = ['terminal', 'python', 'network', 'sql', 'hardware'];
