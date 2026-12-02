import { Block } from './Block';
import { PALETTE } from './layout';

type Vec3 = [number, number, number];

/** Impressora sobre um gaveteiro. */
export function Printer({ position }: { position: Vec3 }) {
  const [x, , z] = position;
  return (
    <>
      <Block position={[x, 0.36, z]} size={[0.6, 0.72, 0.55]} color={PALETTE.metal} solid />
      <Block position={[x, 0.86, z]} size={[0.5, 0.28, 0.45]} color="#e5e7eb" />
      <Block position={[x, 1.01, z - 0.05]} size={[0.4, 0.02, 0.3]} color="#9ca3af" />
      <Block
        position={[x + 0.2, 0.86, z + 0.226]}
        size={[0.06, 0.04, 0.005]}
        color="#22c55e"
        emissive="#22c55e"
        emissiveIntensity={1.5}
      />
    </>
  );
}
