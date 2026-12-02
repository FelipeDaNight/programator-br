import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';

function SpinningCube() {
  const ref = useRef<Mesh>(null);
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 0.6;
    }
  });
  return (
    <mesh ref={ref} position={[0, 0.75, 0]} castShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#3b82f6" />
    </mesh>
  );
}

/** Cena provisória da Etapa 1; será substituída pelo escritório na Etapa 6. */
export function PlaceholderScene() {
  return (
    <Canvas shadows camera={{ position: [3, 2.5, 4], fov: 75 }}>
      <color attach="background" args={['#1e2430']} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 8, 3]} intensity={1.2} castShadow />
      <SpinningCube />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#9ca3af" />
      </mesh>
    </Canvas>
  );
}
