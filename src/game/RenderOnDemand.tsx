import { useThree } from '@react-three/fiber';
import { useGame } from '@state/gameStore';
import { settingsStore } from '@state/settingsStore';
import { useEffect } from 'react';

/** Quadros extras ao parar de desenhar: a física e a câmera assentam no lugar certo. */
const SETTLE_FRAMES = 3;

/**
 * Com a tela do computador/rack aberta ou o jogo pausado, a cena fica parada
 * atrás da interface: não precisa ser desenhada 60 vezes por segundo. Passa a
 * desenhar só quando algo pede (redimensionar a janela, mudar o FOV no menu),
 * deixando a CPU e a GPU para o Monaco, o terminal e o Python.
 *
 * Ao voltar, o primeiro quadro tem um `delta` enorme (o tempo parado): quem anima
 * com `delta` precisa limitá-lo (ver `MAX_FRAME_DELTA`).
 */
export function RenderOnDemand() {
  const idle = useGame((s) => s.mode.kind === 'focused' || s.mode.kind === 'paused');
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    setFrameloop(idle ? 'demand' : 'always');
    if (idle) invalidate(SETTLE_FRAMES);
  }, [idle, setFrameloop, invalidate]);

  // FOV e outras configurações mudam com o jogo pausado: redesenha para mostrar.
  useEffect(
    () =>
      settingsStore.subscribe(() => {
        invalidate(SETTLE_FRAMES);
      }),
    [invalidate],
  );

  return null;
}

/** Maior passo de tempo usado nas animações (s): evita saltos depois de uma pausa. */
export const MAX_FRAME_DELTA = 0.1;
