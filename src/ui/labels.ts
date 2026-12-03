import type { Stage, Track } from '@core/content/schemas';
import type { PythonStatus } from '@sim/python';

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

export const PYTHON_STATUS_LABEL: Record<PythonStatus, string> = {
  loading: 'Carregando o Python… (na primeira vez pode levar alguns segundos)',
  ready: 'Python pronto',
  failed: 'O Python não carregou',
};
