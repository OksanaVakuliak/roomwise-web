import { Euler, Matrix4 } from 'three';
import type { PlaneId, PlaneSpec } from '../geometry';

const rotations: Record<PlaneId, readonly [number, number]> = {
  floor: [-Math.PI / 2, 0],
  ceiling: [Math.PI / 2, 0],
  wallBack: [0, 0],
  wallFront: [0, Math.PI],
  wallLeft: [0, Math.PI / 2],
  wallRight: [0, -Math.PI / 2],
};

export function planeEuler(id: PlaneId): Euler {
  const [x, y] = rotations[id];
  return new Euler(x, y, 0);
}

export function planeMatrix({ id, position }: PlaneSpec): Matrix4 {
  return new Matrix4()
    .makeRotationFromEuler(planeEuler(id))
    .setPosition(...position);
}
