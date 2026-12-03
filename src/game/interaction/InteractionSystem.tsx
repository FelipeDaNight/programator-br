import { acceptsWorldInput } from '@core/gameMachine';
import { gameStore, type InteractTarget } from '@state/gameStore';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Raycaster, Vector2, type Object3D } from 'three';
import { INTERACTABLE_KEY } from './Interactable';

/** Alcance da interação, em metros. */
export const INTERACT_RANGE = 2;

const CENTER = new Vector2(0, 0);

/** Sobe na hierarquia até achar um grupo marcado como interativo. */
function findTarget(object: Object3D | null): InteractTarget | null {
  for (let current = object; current; current = current.parent) {
    const target = current.userData[INTERACTABLE_KEY] as InteractTarget | undefined;
    if (target) return target;
  }
  return null;
}

/**
 * Raio a partir do centro da câmera: o primeiro objeto atingido a até 2 m
 * vira o alvo, se for interativo. Paredes e móveis bloqueiam o raio.
 */
export function InteractionSystem() {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const raycaster = useMemo(() => {
    const r = new Raycaster();
    r.far = INTERACT_RANGE;
    return r;
  }, []);

  useFrame(() => {
    const { mode, setTarget } = gameStore.getState();
    if (!acceptsWorldInput(mode)) return;
    raycaster.setFromCamera(CENTER, camera);
    const [hit] = raycaster.intersectObjects(scene.children, true);
    setTarget(findTarget(hit?.object ?? null));
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyE' || event.repeat) return;
      const { mode, target, showNotice, dispatch } = gameStore.getState();
      if (!acceptsWorldInput(mode) || !target) return;
      if (target.station) {
        // Por enquanto toda estação abre no modo livre; a Etapa 9 liga os chamados.
        dispatch({
          type: 'FOCUS',
          focus: { targetId: target.id, station: target.station, missionId: null },
        });
      } else if (target.message) {
        showNotice(target.message);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return null;
}
