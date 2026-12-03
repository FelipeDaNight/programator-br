import { gameStore } from '@state/gameStore';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';

const RETRY_MESSAGE =
  'O navegador ainda não liberou o mouse. Aguarde um instante e clique de novo.';

/**
 * Liga o pointer lock do navegador à máquina de estados.
 * - Registra no store a função que a UI chama no botão "Jogar".
 * - Traduz `pointerlockchange` em POINTER_LOCKED / POINTER_UNLOCKED.
 * - Solta o mouse ao entrar no modo focado.
 * - F3 liga/desliga o medidor de FPS.
 */
export function PointerLock() {
  const canvas = useThree((s) => s.gl.domElement);

  useEffect(() => {
    const { dispatch, setPointerLockError, setPointerLockRequester } = gameStore.getState();

    const request = () => {
      setPointerLockError(null);
      try {
        // Chrome devolve uma Promise (que rejeita se pedido cedo demais após o ESC);
        // outros navegadores devolvem undefined e avisam via `pointerlockerror`.
        Promise.resolve(canvas.requestPointerLock()).catch(() => {
          setPointerLockError(RETRY_MESSAGE);
        });
      } catch {
        setPointerLockError(RETRY_MESSAGE);
      }
    };

    const onChange = () => {
      dispatch({
        type: document.pointerLockElement === canvas ? 'POINTER_LOCKED' : 'POINTER_UNLOCKED',
      });
    };
    const onError = () => {
      setPointerLockError(RETRY_MESSAGE);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'F3') {
        event.preventDefault(); // F3 também é "localizar" no navegador
        gameStore.getState().toggleFps();
      }
    };

    // Entrou no modo focado: solta o mouse para usar a tela do computador.
    const unsubscribe = gameStore.subscribe((state, previous) => {
      if (
        state.mode.kind === 'entering_focus' &&
        previous.mode.kind !== 'entering_focus' &&
        document.pointerLockElement === canvas
      ) {
        document.exitPointerLock();
      }
    });

    setPointerLockRequester(request);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', onError);
    return () => {
      unsubscribe();
      setPointerLockRequester(null);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', onError);
    };
  }, [canvas]);

  return null;
}
