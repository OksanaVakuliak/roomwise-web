import { FrontSide, MeshBasicMaterial } from 'three';
import type { ElementMaterial, SceneColors } from '../../types';

const GLASS_OPACITY = 0.45;

export function createElementMaterial(
  key: ElementMaterial,
  colors: SceneColors,
): MeshBasicMaterial {
  const glass = key === 'glass';
  return new MeshBasicMaterial({
    color: colors.elements[key],
    vertexColors: true,
    side: FrontSide,
    transparent: glass,
    opacity: glass ? GLASS_OPACITY : 1,
    depthWrite: !glass,
  });
}
