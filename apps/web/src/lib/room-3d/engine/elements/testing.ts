import type { OpeningKind, PlacedOpening, Wall } from '@roomwise/calc-engine';
import { Box3, type BufferGeometry, Vector3 } from 'three';
import { expect } from 'vitest';
import type { RoomSize } from '../../geometry';
import type { ElementMaterial, SceneColors } from '../../types';
import { WALL_PLANES } from '../../wall-cells';
import type { RoomElementsMesh } from './index';

export const ROOM: RoomSize = { lengthM: 5, widthM: 4, heightM: 2.7 };
export const THICKNESS = 0.12;

export const COLORS: SceneColors = {
  background: '#000000',
  neutral: '#888888',
  edge: '#222222',
  elements: {
    leaf: '#aa5500',
    frame: '#ffffff',
    glass: '#88ccff',
    skirting: '#cccccc',
  },
};

type Sizes = {
  widthMm: number;
  heightMm: number;
  bottomMm: number;
  depthMm: number;
};

export const SIZES: Record<OpeningKind, Sizes> = {
  DOOR_INTERIOR: { widthMm: 800, heightMm: 2000, bottomMm: 0, depthMm: 40 },
  DOOR_ENTRANCE: { widthMm: 900, heightMm: 2050, bottomMm: 0, depthMm: 70 },
  DOOR_SLIDING: { widthMm: 800, heightMm: 2000, bottomMm: 0, depthMm: 40 },
  WINDOW: { widthMm: 1400, heightMm: 1500, bottomMm: 850, depthMm: 70 },
  BALCONY_BLOCK: { widthMm: 1500, heightMm: 2100, bottomMm: 0, depthMm: 70 },
  ARCH: { widthMm: 1000, heightMm: 2100, bottomMm: 0, depthMm: 0 },
};

export const WALLS: Wall[] = ['A', 'B', 'C', 'D'];
export const OFFSET_MM = 600;

export function opening(
  kind: OpeningKind,
  wall: Wall,
  overrides: Partial<PlacedOpening> = {},
): PlacedOpening {
  return {
    clientId: `added:${kind}:1`,
    typeId: kind,
    kind,
    wall,
    offsetMm: OFFSET_MM,
    reduced: false,
    casing: null,
    sill: null,
    ...SIZES[kind],
    ...overrides,
  };
}

export function inWall(wall: Wall, { x, y, z }: Vector3) {
  const halfL = ROOM.lengthM / 2;
  const halfW = ROOM.widthM / 2;
  const frames = {
    A: { along: halfW - z, inward: x + halfL },
    B: { along: x + halfL, inward: z + halfW },
    C: { along: z + halfW, inward: halfL - x },
    D: { along: halfL - x, inward: halfW - z },
  };
  return new Vector3(frames[wall].along, y, frames[wall].inward);
}

export function vertices(geometry: BufferGeometry): Vector3[] {
  const position = geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, index) =>
    new Vector3().fromBufferAttribute(position, index),
  );
}

export function wallBounds(
  elements: RoomElementsMesh,
  wall: Wall,
  only?: ElementMaterial,
) {
  const points = elements.meshes
    .filter(({ material }) => !only || material === only)
    .flatMap(({ mesh }) => vertices(mesh.geometry))
    .map((point) => inWall(wall, point));
  return new Box3().setFromPoints(points);
}

export function wallFaces(
  elements: RoomElementsMesh,
  wall: Wall,
  only?: ElementMaterial,
): Box3[] {
  return elements.meshes
    .filter(({ material }) => !only || material === only)
    .flatMap(({ mesh, ranges }) => {
      const points = vertices(mesh.geometry);
      const index = Array.from(mesh.geometry.getIndex()?.array ?? []);
      return ranges
        .filter((range) => range.wall === WALL_PLANES[wall])
        .flatMap(({ start, count }) =>
          Array.from({ length: count / 6 }, (_, face) => {
            const corners = index
              .slice(start + face * 6, start + face * 6 + 6)
              .map((vertex) => inWall(wall, points[vertex]));
            return new Box3().setFromPoints(corners);
          }),
        );
    });
}

export function meshOf(elements: RoomElementsMesh, material: ElementMaterial) {
  const found = elements.meshes.find((entry) => entry.material === material);
  if (!found) throw new Error(`no ${material} mesh`);
  return found.mesh;
}

export function expectWoundAlongNormals(elements: RoomElementsMesh) {
  for (const { mesh } of elements.meshes) {
    const points = vertices(mesh.geometry);
    const normal = mesh.geometry.getAttribute('normal');
    const index = Array.from(mesh.geometry.getIndex()?.array ?? []);
    expect(index.length).toBeGreaterThan(0);
    for (let start = 0; start < index.length; start += 3) {
      const [a, b, c] = index.slice(start, start + 3);
      const face = new Vector3()
        .subVectors(points[b], points[a])
        .cross(new Vector3().subVectors(points[c], points[a]))
        .normalize();
      const stored = new Vector3().fromBufferAttribute(normal, a);
      expect(face.dot(stored)).toBeCloseTo(1, 4);
    }
  }
}
