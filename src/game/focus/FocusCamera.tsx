import { isFocusMode } from '@core/gameMachine';
import { gameStore } from '@state/gameStore';
import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { FOCUS_ANCHORS } from '../office/layout';
import { MAX_FRAME_DELTA } from '../RenderOnDemand';
import { anchorViewpoint, easeInOut, FOCUS_SECONDS } from './viewpoint';

interface Pose {
  position: Vector3;
  quaternion: Quaternion;
}

const poseOf = (camera: PerspectiveCamera): Pose => ({
  position: camera.position.clone(),
  quaternion: camera.quaternion.clone(),
});

const UP = new Vector3(0, 1, 0);

/** Pose da câmera diante da âncora do objeto (ou null se o objeto não tem âncora). */
function anchorPose(targetId: string, fov: number): Pose | null {
  const anchor = FOCUS_ANCHORS[targetId];
  if (!anchor) return null;
  const { position, lookAt } = anchorViewpoint(anchor, fov);
  const eye = new Vector3(...position);
  const matrix = new Matrix4().lookAt(eye, new Vector3(...lookAt), UP);
  return { position: eye, quaternion: new Quaternion().setFromRotationMatrix(matrix) };
}

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Leva a câmera dos olhos do jogador até a âncora do objeto (~0,4 s) e de volta.
 * Só conhece âncoras: telas novas (SQL, hardware) não mexem aqui.
 * Fora do foco quem controla a câmera é o Player.
 */
export function FocusCamera() {
  const canvas = useThree((s) => s.gl.domElement);
  /** Pose dos olhos do jogador antes de entrar (destino da volta). */
  const home = useRef<Pose | null>(null);
  /** Trecho em andamento: de onde saiu, para onde vai e há quanto tempo. */
  const leg = useRef<{ kind: 'enter' | 'exit'; from: Pose; to: Pose; elapsed: number } | null>(
    null,
  );

  useFrame((state, delta) => {
    const { mode, dispatch } = gameStore.getState();
    if (!isFocusMode(mode)) {
      leg.current = null;
      home.current = null;
      return;
    }
    if (mode.kind === 'focused') return;

    const camera = state.camera as PerspectiveCamera;
    const kind = mode.kind === 'entering_focus' ? 'enter' : 'exit';
    if (leg.current?.kind !== kind) {
      const from = poseOf(camera);
      if (kind === 'enter') home.current = from;
      const to =
        kind === 'enter'
          ? (anchorPose(mode.focus.targetId, camera.fov) ?? from)
          : (home.current ?? from);
      leg.current = { kind, from, to, elapsed: 0 };
    }

    const current = leg.current;
    current.elapsed += Math.min(delta, MAX_FRAME_DELTA);
    const duration = prefersReducedMotion() ? 0 : FOCUS_SECONDS;
    const t = duration > 0 ? Math.min(1, current.elapsed / duration) : 1;
    const eased = easeInOut(t);
    camera.position.lerpVectors(current.from.position, current.to.position, eased);
    camera.quaternion.slerpQuaternions(current.from.quaternion, current.to.quaternion, eased);

    if (t >= 1) {
      dispatch({ type: 'CAMERA_ARRIVED', pointerLocked: document.pointerLockElement === canvas });
    }
  });

  return null;
}
