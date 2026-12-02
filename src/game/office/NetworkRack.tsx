import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { MeshStandardMaterial } from 'three';
import { Block } from './Block';
import { PALETTE } from './layout';

type Vec3 = [number, number, number];

const UNITS = 7;
const UNIT_GAP = 0.2;

/** Rack de rede: gabinete escuro com equipamentos de 1U e LEDs piscando. */
export function NetworkRack({ position }: { position: Vec3 }) {
  const [x, , z] = position;
  const front = z + 0.451;
  return (
    <>
      <Block
        position={[x, 1, z]}
        size={[0.65, 2, 0.9]}
        color={PALETTE.dark}
        metalness={0.3}
        solid
      />
      {Array.from({ length: UNITS }, (_, i) => {
        const y = 0.35 + i * UNIT_GAP;
        return (
          <group key={i}>
            <Block
              position={[x, y, front]}
              size={[0.56, 0.08, 0.01]}
              color="#374151"
              metalness={0.4}
            />
            {Array.from({ length: 6 }, (_, j) => (
              <BlinkingLed
                key={j}
                position={[x - 0.22 + j * 0.05, y, front + 0.006]}
                color={j % 3 === 2 ? '#f59e0b' : '#22c55e'}
                seed={i * 7 + j}
              />
            ))}
          </group>
        );
      })}
    </>
  );
}

function BlinkingLed({ position, color, seed }: { position: Vec3; color: string; seed: number }) {
  const material = useRef<MeshStandardMaterial>(null);
  const speed = 2 + (seed % 5);
  useFrame(({ clock }) => {
    if (material.current) {
      const on = Math.sin(clock.elapsedTime * speed + seed * 1.7) > -0.3;
      material.current.emissiveIntensity = on ? 2.5 : 0.1;
    }
  });
  return (
    <mesh position={position}>
      <boxGeometry args={[0.018, 0.018, 0.004]} />
      <meshStandardMaterial ref={material} color={color} emissive={color} emissiveIntensity={2.5} />
    </mesh>
  );
}
