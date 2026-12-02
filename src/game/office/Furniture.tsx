import { Block, BoxCollider } from './Block';
import { PALETTE } from './layout';

type Vec3 = [number, number, number];

const DESK = { width: 1.4, depth: 0.7, height: 0.75, top: 0.05 } as const;

/** Mesa: tampo + 4 pés, com um colisor único do tamanho da mesa inteira. */
export function Desk({ position }: { position: Vec3 }) {
  const [x, , z] = position;
  const legX = DESK.width / 2 - 0.06;
  const legZ = DESK.depth / 2 - 0.06;
  const legH = DESK.height - DESK.top;
  return (
    <>
      <Block
        position={[x, DESK.height - DESK.top / 2, z]}
        size={[DESK.width, DESK.top, DESK.depth]}
        color={PALETTE.deskTop}
      />
      {[
        [-legX, -legZ],
        [legX, -legZ],
        [-legX, legZ],
        [legX, legZ],
      ].map(([dx = 0, dz = 0], i) => (
        <Block
          key={i}
          position={[x + dx, legH / 2, z + dz]}
          size={[0.05, legH, 0.05]}
          color={PALETTE.metal}
        />
      ))}
      <BoxCollider
        position={[x, DESK.height / 2, z]}
        size={[DESK.width, DESK.height, DESK.depth]}
      />
    </>
  );
}

/** Monitor, teclado e gabinete sobre uma mesa cujo centro está em `position`. */
export function Computer({ position, on }: { position: Vec3; on: boolean }) {
  const [x, , z] = position;
  const top = DESK.height;
  return (
    <>
      {/* base e haste */}
      <Block position={[x, top + 0.01, z - 0.18]} size={[0.22, 0.02, 0.16]} color={PALETTE.black} />
      <Block position={[x, top + 0.14, z - 0.2]} size={[0.04, 0.24, 0.03]} color={PALETTE.black} />
      {/* moldura e tela */}
      <Block position={[x, top + 0.36, z - 0.2]} size={[0.62, 0.38, 0.04]} color={PALETTE.black} />
      <Block
        position={[x, top + 0.36, z - 0.177]}
        size={[0.58, 0.34, 0.005]}
        color={on ? PALETTE.screenOn : PALETTE.screenOff}
        emissive={on ? PALETTE.screenOn : '#000000'}
        emissiveIntensity={on ? 0.9 : 0}
        roughness={0.3}
      />
      {/* teclado e mouse */}
      <Block position={[x, top + 0.015, z + 0.1]} size={[0.44, 0.02, 0.14]} color={PALETTE.dark} />
      <Block
        position={[x + 0.32, top + 0.015, z + 0.1]}
        size={[0.06, 0.02, 0.1]}
        color={PALETTE.dark}
      />
      {/* gabinete no chão, ao lado da mesa */}
      <Block position={[x + 0.5, 0.22, z]} size={[0.2, 0.44, 0.45]} color={PALETTE.dark} solid />
      <Block
        position={[x + 0.5, 0.38, z + 0.226]}
        size={[0.02, 0.02, 0.005]}
        color="#22c55e"
        emissive="#22c55e"
        emissiveIntensity={on ? 2 : 0}
      />
    </>
  );
}

/** Cadeira de escritório simples; `facing` = 1 olha para -Z, -1 para +Z. */
export function Chair({ position, facing = 1 }: { position: Vec3; facing?: 1 | -1 }) {
  const [x, , z] = position;
  return (
    <>
      <Block position={[x, 0.22, z]} size={[0.06, 0.44, 0.06]} color={PALETTE.metal} />
      <Block position={[x, 0.03, z]} size={[0.5, 0.04, 0.5]} color={PALETTE.metal} />
      <Block position={[x, 0.47, z]} size={[0.46, 0.07, 0.46]} color={PALETTE.chair} />
      <Block
        position={[x, 0.78, z + 0.21 * facing]}
        size={[0.44, 0.55, 0.06]}
        color={PALETTE.chair}
      />
      <BoxCollider position={[x, 0.45, z]} size={[0.5, 0.9, 0.5]} />
    </>
  );
}

/** Vaso com planta (icosaedro low-poly). */
export function Plant({ position }: { position: Vec3 }) {
  const [x, , z] = position;
  return (
    <>
      <mesh position={[x, 0.22, z]}>
        <cylinderGeometry args={[0.2, 0.16, 0.44, 8]} />
        <meshStandardMaterial color={PALETTE.plantPot} roughness={0.9} />
      </mesh>
      <mesh position={[x, 0.78, z]}>
        <icosahedronGeometry args={[0.38, 0]} />
        <meshStandardMaterial color={PALETTE.leaves} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[x + 0.12, 1.08, z - 0.05]}>
        <icosahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial color={PALETTE.leaves} roughness={0.9} flatShading />
      </mesh>
      <BoxCollider position={[x, 0.6, z]} size={[0.6, 1.2, 0.6]} />
    </>
  );
}
