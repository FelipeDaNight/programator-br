import { Block } from './Block';
import { PALETTE, ROOM } from './layout';

const HALF_W = ROOM.width / 2;
const HALF_D = ROOM.depth / 2;
const T = ROOM.wallThickness;
const H = ROOM.height;

/** Piso, teto, paredes (com colisão), janelas, porta e luminárias. */
export function Room() {
  return (
    <>
      {/* piso e teto */}
      <Block
        position={[0, -0.05, 0]}
        size={[ROOM.width, 0.1, ROOM.depth]}
        color={PALETTE.floor}
        solid
      />
      <Block
        position={[0, H + 0.05, 0]}
        size={[ROOM.width, 0.1, ROOM.depth]}
        color={PALETTE.ceiling}
      />

      {/* paredes */}
      <Block
        position={[0, H / 2, -HALF_D - T / 2]}
        size={[ROOM.width + 2 * T, H, T]}
        color={PALETTE.wall}
        solid
      />
      <Block
        position={[0, H / 2, HALF_D + T / 2]}
        size={[ROOM.width + 2 * T, H, T]}
        color={PALETTE.wall}
        solid
      />
      <Block
        position={[-HALF_W - T / 2, H / 2, 0]}
        size={[T, H, ROOM.depth]}
        color={PALETTE.wall}
        solid
      />
      <Block
        position={[HALF_W + T / 2, H / 2, 0]}
        size={[T, H, ROOM.depth]}
        color={PALETTE.wall}
        solid
      />

      {/* faixa de cor na parede do fundo */}
      <Block
        position={[0, 0.5, -HALF_D + 0.005]}
        size={[ROOM.width, 1, 0.01]}
        color={PALETTE.wallAccent}
      />

      {/* janelas na parede direita: "céu" emissivo com montantes */}
      {[-2.5, 0, 2.5].map((z) => (
        <group key={z}>
          <Block
            position={[HALF_W - 0.005, 1.75, z]}
            size={[0.01, 1.3, 2]}
            color={PALETTE.sky}
            emissive={PALETTE.sky}
            emissiveIntensity={0.8}
          />
          <Block
            position={[HALF_W - 0.02, 1.75, z]}
            size={[0.03, 1.3, 0.06]}
            color={PALETTE.metal}
          />
          <Block
            position={[HALF_W - 0.02, 1.08, z]}
            size={[0.06, 0.04, 2.06]}
            color={PALETTE.metal}
          />
          <Block
            position={[HALF_W - 0.02, 2.42, z]}
            size={[0.03, 0.04, 2.06]}
            color={PALETTE.metal}
          />
        </group>
      ))}

      {/* porta (decorativa) na parede da frente */}
      <Block position={[-3.5, 1.05, HALF_D - 0.02]} size={[1, 2.1, 0.04]} color={PALETTE.wood} />
      <Block
        position={[-3.1, 1.05, HALF_D - 0.06]}
        size={[0.12, 0.03, 0.04]}
        color={PALETTE.metal}
        metalness={0.6}
      />

      {/* luminárias embutidas no teto */}
      {[-3, 0, 3].flatMap((x) =>
        [-2.2, 1.8].map((z) => (
          <Block
            key={`${x},${z}`}
            position={[x, H - 0.01, z]}
            size={[1.2, 0.02, 0.6]}
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={1}
          />
        )),
      )}
    </>
  );
}
