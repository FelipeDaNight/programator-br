import { gameStore, type InteractTarget } from '@state/gameStore';
import { useEffect, useRef, type ReactNode } from 'react';
import { Color, Mesh, MeshStandardMaterial, type Group } from 'three';

const HIGHLIGHT = new Color('#60a5fa');
const HIGHLIGHT_INTENSITY = 0.35;

export const INTERACTABLE_KEY = 'interactable';

interface Saved {
  material: MeshStandardMaterial;
  emissive: Color;
  intensity: number;
}

/**
 * Marca um grupo de meshes como interativo. O InteractionSystem encontra o
 * alvo pelo `userData` e este componente cuida do destaque (emissive).
 */
export function Interactable({ children, ...target }: InteractTarget & { children: ReactNode }) {
  const group = useRef<Group>(null);
  const { id } = target;

  useEffect(() => {
    const root = group.current;
    if (!root) return;

    // Materiais próprios para não destacar outros objetos que compartilham o material.
    const saved: Saved[] = [];
    root.traverse((object) => {
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
        const material = object.material.clone();
        object.material = material;
        saved.push({
          material,
          emissive: material.emissive.clone(),
          intensity: material.emissiveIntensity,
        });
      }
    });

    const apply = (highlighted: boolean) => {
      for (const { material, emissive, intensity } of saved) {
        if (highlighted) {
          material.emissive.copy(emissive).lerp(HIGHLIGHT, 0.8);
          material.emissiveIntensity = Math.max(intensity, HIGHLIGHT_INTENSITY);
        } else {
          material.emissive.copy(emissive);
          material.emissiveIntensity = intensity;
        }
      }
    };

    apply(gameStore.getState().target?.id === id);
    return gameStore.subscribe((state, previous) => {
      const now = state.target?.id === id;
      if (now !== (previous.target?.id === id)) apply(now);
    });
  }, [id]);

  return (
    <group ref={group} userData={{ [INTERACTABLE_KEY]: target }}>
      {children}
    </group>
  );
}
