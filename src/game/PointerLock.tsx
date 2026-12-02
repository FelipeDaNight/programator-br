import { gameStore } from '@state/gameStore';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';

const RETRY_MESSAGE =
  'O navegador ainda não liberou o mouse. Aguarde um instante e clique de novo.';

/**
 * Liga o pointer lock do navegador à máquina de estados.
 * - Registra no store a função que a UI chama no botão "Jogar".
 * - Traduz `pointerlockchange` em POINTER_LOCKED / POINTER_UNLOCKED.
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

    setPointerLockRequester(request);
    document.addEventListener('pointerlockchange', onChange);
    document.addEventListener('pointerlockerror', onError);
    return () => {
      setPointerLockRequester(null);
      document.removeEventListener('pointerlockchange', onChange);
      document.removeEventListener('pointerlockerror', onError);
    };
  }, [canvas]);

  return null;
}
