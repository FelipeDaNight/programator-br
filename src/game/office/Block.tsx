import { CuboidCollider } from '@react-three/rapier';
import type { ReactNode } from 'react';

type Vec3 = [number, number, number];

export interface BlockProps {
  /** Centro da caixa. */
  position: Vec3;
  /** Dimensões totais (largura, altura, profundidade). */
  size: Vec3;
  color: string;
  /** Cria um colisor de caixa com as mesmas dimensões. Exige um RigidBody "fixed" acima. */
  solid?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  children?: ReactNode;
}

/** Caixa low-poly: a peça básica de todo o escritório. */
export function Block({
  position,
  size,
  color,
  solid = false,
  emissive = '#000000',
  emissiveIntensity = 0,
  roughness = 0.85,
  metalness = 0,
}: BlockProps) {
  return (
    <>
      <mesh position={position}>
        <boxGeometry args={size} />
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
          roughness={roughness}
          metalness={metalness}
        />
      </mesh>
      {solid && (
        <CuboidCollider position={position} args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      )}
    </>
  );
}

/** Colisor invisível: volume de colisão de um móvel composto por várias peças. */
export function BoxCollider({ position, size }: { position: Vec3; size: Vec3 }) {
  return <CuboidCollider position={position} args={[size[0] / 2, size[1] / 2, size[2] / 2]} />;
}
