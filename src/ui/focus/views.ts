import type { Station } from '@core/content/schemas';
import type { ComponentType } from 'react';
import { DesktopView } from '../desktop/DesktopView';
import { RackView } from '../rack/RackView';
import type { FocusViewProps } from './types';

/**
 * Registro das telas do modo focado: estação → componente.
 * Uma estação nova (SQL, bancada de hardware) só precisa entrar aqui e ganhar
 * uma âncora no cenário; a câmera e a máquina de estados não mudam.
 * O `Record` obriga a ter uma tela para cada estação do schema.
 */
export const FOCUS_VIEWS: Readonly<Record<Station, ComponentType<FocusViewProps>>> = {
  workstation: DesktopView,
  rack: RackView,
};
