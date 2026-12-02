import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Suspense } from 'react';
import { InteractionSystem } from './interaction/InteractionSystem';
import { SPAWN, SPAWN_YAW } from './office/layout';
import { Office } from './office/Office';
import { Player } from './player/Player';
import { PointerLock } from './PointerLock';

/** Cena 3D: escritório + jogador em primeira pessoa. */
export function World() {
  return (
    <Canvas camera={{ fov: 75, near: 0.05, far: 60 }} dpr={[1, 2]}>
      <color attach="background" args={['#0f172a']} />
      <ambientLight intensity={0.6} />
      <hemisphereLight args={['#ffffff', '#6b7280', 0.9]} />
      {[-3, 0, 3].map((x) => (
        <pointLight key={x} position={[x, 2.7, 0]} intensity={6} distance={9} decay={1.6} />
      ))}
      <directionalLight position={[8, 4, 0]} intensity={0.5} color="#dbeafe" />

      <Suspense fallback={null}>
        <Physics timeStep={1 / 60}>
          <Office />
          <Player spawn={SPAWN} spawnYaw={SPAWN_YAW} />
        </Physics>
      </Suspense>

      <PointerLock />
      <InteractionSystem />
    </Canvas>
  );
}
