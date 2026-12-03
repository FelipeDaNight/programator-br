import { describe, expect, it } from 'vitest';
import { FOCUS_ANCHORS } from '../office/layout';
import { anchorViewpoint, easeInOut } from './viewpoint';

describe('câmera do modo focado', () => {
  it('easeInOut começa em 0, termina em 1, passa pelo meio e não sai do intervalo', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
    expect(easeInOut(0.25)).toBeLessThan(0.25);
  });

  it('enquadra a altura pedida: a câmera fica na frente da tela, olhando para ela', () => {
    const anchor = {
      center: [1, 1, 0] as [number, number, number],
      normal: [0, 0, 1] as [number, number, number],
      height: 0.3,
    };
    const { position, lookAt } = anchorViewpoint(anchor, 90);
    // tan(45°) = 1 → distância = metade da altura
    expect(position[0]).toBeCloseTo(1);
    expect(position[1]).toBeCloseTo(1);
    expect(position[2]).toBeCloseTo(0.15);
    expect(lookAt).toEqual([1, 1, 0]);
  });

  it('FOV maior aproxima a câmera', () => {
    const anchor = FOCUS_ANCHORS['workstation-main'];
    if (!anchor) throw new Error('âncora do computador sumiu');
    const near = anchorViewpoint(anchor, 100).position[2];
    const far = anchorViewpoint(anchor, 60).position[2];
    expect(near).toBeLessThan(far);
    // Nunca atravessa a tela nem fica a mais de meio metro dela.
    for (const fov of [60, 75, 100]) {
      const distance = anchorViewpoint(anchor, fov).position[2] - anchor.center[2];
      expect(distance).toBeGreaterThan(0.1);
      expect(distance).toBeLessThan(0.5);
    }
  });

  it('existe âncora para cada estação interativa', () => {
    expect(Object.keys(FOCUS_ANCHORS).sort()).toEqual(['rack-main', 'workstation-main']);
  });
});
