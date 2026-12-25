import type { ElementMaterial, SceneColors } from './types';

const ELEMENT_MATERIALS: ElementMaterial[] = [
  'leaf',
  'frame',
  'glass',
  'skirting',
];

export function sameSceneColors(a: SceneColors, b: SceneColors): boolean {
  return (
    a.background === b.background &&
    a.neutral === b.neutral &&
    a.edge === b.edge &&
    ELEMENT_MATERIALS.every((key) => a.elements[key] === b.elements[key])
  );
}
