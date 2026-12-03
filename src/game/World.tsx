import { Stats } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { useGame } from '@state/gameStore';
import { Suspense } from 'react';
import { FocusCamera } from './focus/FocusCamera';
import { InteractionSystem } from './interaction/InteractionSystem';
import { SPAWN, SPAWN_YAW } from './office/layout';
import { Office } from './office/Office';
import { Player } from './player/Player';
import { PointerLock } from './PointerLock';
import { RenderOnDemand } from './RenderOnDemand';

/** Cena 3D: escritório + jogador em primeira pessoa. */
export function World() {
  const showFps = useGame((s) => s.showFps);
  return (
    // dpr máx. 1,5: telas com zoom de 200% renderizariam 4x os pixels, pesado em GPUs integradas.
    <Canvas camera={{ fov: 75, near: 0.05, far: 60 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#0f172a']} />
      <ambientLight intensity={0.6} />
      <hemisphereLight args={['#ffffff', '#6b7280', 0.9]} />
      {[-3, 0, 3].map((x) => (
        <pointLight key={x} position={[x, 2.7, 0]} intensity={6} distance={9} decay={1.6} />
      ))}
      <directionalLight position={[8, 4, 0]} intensity={0.5} color="#dbeafe" />

      <Suspense fallback={null}>
        {/*
          Um passo de física por quadro desenhado ("vary"). Com passo fixo, em telas acima
          de 60 Hz havia quadros sem passo (a câmera engasgava) e, abaixo de 60 FPS, passos
          extras descartavam movimento. Não há corpos dinâmicos, então o passo variável é seguro.
        */}
        <Physics timeStep="vary">
          <Office />
          <Player spawn={SPAWN} spawnYaw={SPAWN_YAW} />
        </Physics>
      </Suspense>

      <PointerLock />
      <InteractionSystem />
      <FocusCamera />
      <RenderOnDemand />
      {showFps && <Stats />}
    </Canvas>
  );
}
