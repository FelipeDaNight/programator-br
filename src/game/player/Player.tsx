import { acceptsWorldInput, isFocusMode } from '@core/gameMachine';
import { gameStore } from '@state/gameStore';
import { settingsStore } from '@state/settingsStore';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider,
  RigidBody,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { MAX_FRAME_DELTA } from '../RenderOnDemand';
import { applyMouseDelta, type Look } from './look';
import {
  applyKey,
  horizontalStep,
  NO_INPUT,
  nextVerticalVelocity,
  type MoveInput,
} from './movement';

/** Tipo do controlador vindo do próprio @react-three/rapier (evita a cópia do Rapier em @types/three). */
type CharacterController = ReturnType<
  ReturnType<typeof useRapier>['world']['createCharacterController']
>;

/** Cápsula: raio 0,3 m e altura total 1,6 m; olhos a 1,6 m do chão. */
const RADIUS = 0.3;
const HALF_HEIGHT = 0.5;
const CENTER_HEIGHT = HALF_HEIGHT + RADIUS; // 0,8 m
const EYE_OFFSET = 0.8; // acima do centro da cápsula

export interface PlayerProps {
  spawn: [number, number, number];
  /** Direção inicial do olhar (rad); 0 = olhando para -Z. */
  spawnYaw?: number;
}

export function Player({ spawn, spawnYaw = 0 }: PlayerProps) {
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  // Com a cena parada (pausa/foco, ver RenderOnDemand), pede um quadro ao montar
  // para a câmera ir para os olhos do jogador.
  useEffect(() => {
    invalidate();
  }, [invalidate]);
  const { world } = useRapier();
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);

  const input = useRef<MoveInput>(NO_INPUT);
  const look = useRef<Look>({ yaw: spawnYaw, pitch: 0 });
  const verticalVelocity = useRef(0);

  // Controlador de personagem do Rapier: desliza nas paredes, sobe degraus baixos.
  // Criado e liberado no mesmo efeito (o StrictMode monta duas vezes; um useMemo
  // reaproveitaria um controlador já liberado na memória do WASM).
  const controller = useRef<CharacterController | null>(null);
  useEffect(() => {
    const c = world.createCharacterController(0.02);
    c.enableAutostep(0.25, 0.2, false);
    c.enableSnapToGround(0.3);
    c.setSlideEnabled(true);
    controller.current = c;
    return () => {
      controller.current = null;
      world.removeCharacterController(c);
    };
  }, [world]);

  // Teclado e mouse.
  useEffect(() => {
    const isActive = () => acceptsWorldInput(gameStore.getState().mode);

    const onKey = (pressed: boolean) => (event: KeyboardEvent) => {
      if (!isActive()) return;
      input.current = applyKey(input.current, event.code, pressed);
    };
    const onKeyDown = onKey(true);
    const onKeyUp = onKey(false);
    const onMouseMove = (event: MouseEvent) => {
      if (!isActive() || document.pointerLockElement !== canvas) return;
      const { mouseSensitivity } = settingsStore.getState().settings;
      look.current = applyMouseDelta(
        look.current,
        event.movementX,
        event.movementY,
        mouseSensitivity,
      );
    };
    // Ao pausar, solta todas as teclas (evita andar sozinho ao voltar).
    const unsubscribe = gameStore.subscribe((state, previous) => {
      if (state.mode !== previous.mode && !acceptsWorldInput(state.mode)) input.current = NO_INPUT;
    });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('mousemove', onMouseMove);
      unsubscribe();
    };
  }, [canvas]);

  useFrame((state, frameDelta) => {
    const delta = Math.min(frameDelta, MAX_FRAME_DELTA);
    const camera = state.camera as PerspectiveCamera;
    // FOV das configurações (só recalcula a projeção quando muda).
    const { fov } = settingsStore.getState().settings;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const rigidBody = body.current;
    const capsule = collider.current;
    const characterController = controller.current;
    if (!rigidBody || !capsule || !characterController) {
      // A física ainda está montando: pede mais um quadro até poder posicionar a câmera.
      state.invalidate();
      return;
    }

    const step = horizontalStep(input.current, look.current.yaw, delta);
    verticalVelocity.current = nextVerticalVelocity(
      verticalVelocity.current,
      characterController.computedGrounded(),
      delta,
    );
    characterController.computeColliderMovement(capsule, {
      x: step.x,
      y: verticalVelocity.current * Math.min(delta, 1 / 20),
      z: step.z,
    });
    const move = characterController.computedMovement();
    const position = rigidBody.translation();
    const next = { x: position.x + move.x, y: position.y + move.y, z: position.z + move.z };
    rigidBody.setNextKinematicTranslation(next);

    // No modo focado a câmera é da FocusCamera; o corpo fica parado onde estava.
    if (isFocusMode(gameStore.getState().mode)) return;
    camera.position.set(next.x, next.y + EYE_OFFSET, next.z);
    camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ');
  });

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[spawn[0], spawn[1] + CENTER_HEIGHT, spawn[2]]}
      enabledRotations={[false, false, false]}
    >
      <CapsuleCollider ref={collider} args={[HALF_HEIGHT, RADIUS]} />
    </RigidBody>
  );
}
