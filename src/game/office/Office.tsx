import { RigidBody } from '@react-three/rapier';
import { Interactable } from '../interaction/Interactable';
import { Block } from './Block';
import { Chair, Computer, Desk, Plant } from './Furniture';
import { PALETTE, PLACES } from './layout';
import { NetworkRack } from './NetworkRack';
import { Printer } from './Printer';
import { Room } from './Room';

/** Escritório da Fase 1: três mesas, o rack de rede, impressora e decoração. */
export function Office() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <Room />

      {/* Sua mesa (estação de trabalho interativa) */}
      <Desk position={PLACES.myDesk} />
      <Interactable id="workstation-main" label="Usar computador" station="workstation">
        <Computer position={PLACES.myDesk} on />
      </Interactable>
      <Chair position={[PLACES.myDesk[0], 0, -0.85]} />

      {/* Mesa da Rita */}
      <Desk position={PLACES.ritaDesk} />
      <Interactable
        id="computer-rita"
        label="Olhar o computador da Rita"
        station={null}
        message="Tela bloqueada. A Rita foi buscar um café."
      >
        <Computer position={PLACES.ritaDesk} on />
      </Interactable>
      <Chair position={[PLACES.ritaDesk[0], 0, -0.85]} />

      {/* Mesa vazia */}
      <Desk position={PLACES.spareDesk} />
      <Computer position={PLACES.spareDesk} on={false} />
      <Chair position={[PLACES.spareDesk[0], 0, -0.85]} />

      {/* Rack de rede no canto do fundo */}
      <Interactable id="rack-main" label="Abrir rack de rede" station="rack">
        <NetworkRack position={PLACES.rack} />
      </Interactable>

      {/* Impressora encostada na parede esquerda */}
      <Interactable
        id="printer"
        label="Verificar impressora"
        station={null}
        message="A impressora está funcionando. Por enquanto..."
      >
        <Printer position={[-5.55, 0, 1.2]} />
      </Interactable>

      {/* Quadro branco na parede esquerda */}
      <Block position={[-5.98, 1.55, -1.8]} size={[0.03, 1, 1.8]} color="#f8fafc" roughness={0.4} />
      <Block position={[-5.97, 1.02, -1.8]} size={[0.06, 0.04, 1.8]} color={PALETTE.metal} />

      <Plant position={[-5.4, 0, -4.4]} />
      <Plant position={[5.4, 0, 4.4]} />
    </RigidBody>
  );
}
