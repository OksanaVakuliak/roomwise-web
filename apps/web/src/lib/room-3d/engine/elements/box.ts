import type { PlacedOpening } from '@roomwise/calc-engine';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Vec3 } from '../../geometry';
import type { ElementMaterial } from '../../types';

export type Face = 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';

export type Rect = { x0: number; x1: number; y0: number; y1: number };

export type Bounds = Rect & { z0: number; z1: number };

export type OpeningFrame = Rect & { thicknessM: number };

export type Part = { material: ElementMaterial; geometry: BufferGeometry };

type FaceSpec = { normal: Vec3; corners: (bounds: Bounds) => Vec3[] };

const BOUNDARY_TOLERANCE_M = 1e-6;

const FACES: Record<Face, FaceSpec> = {
  front: {
    normal: [0, 0, 1],
    corners: ({ x0, x1, y0, y1, z1 }) => [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
  },
  back: {
    normal: [0, 0, -1],
    corners: ({ x0, x1, y0, y1, z0 }) => [
      [x1, y0, z0],
      [x0, y0, z0],
      [x0, y1, z0],
      [x1, y1, z0],
    ],
  },
  right: {
    normal: [1, 0, 0],
    corners: ({ x1, y0, y1, z0, z1 }) => [
      [x1, y0, z1],
      [x1, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
    ],
  },
  left: {
    normal: [-1, 0, 0],
    corners: ({ x0, y0, y1, z0, z1 }) => [
      [x0, y0, z0],
      [x0, y0, z1],
      [x0, y1, z1],
      [x0, y1, z0],
    ],
  },
  top: {
    normal: [0, 1, 0],
    corners: ({ x0, x1, y1, z0, z1 }) => [
      [x0, y1, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
  },
  bottom: {
    normal: [0, -1, 0],
    corners: ({ x0, x1, y0, z0, z1 }) => [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y0, z1],
      [x0, y0, z1],
    ],
  },
};

const FACE_NAMES = Object.keys(FACES) as Face[];

export function box(
  bounds: Bounds,
  omit: readonly Face[] = [],
): BufferGeometry {
  const faces = FACE_NAMES.filter((face) => !omit.includes(face)).map(
    (face) => FACES[face],
  );
  const geometry = new BufferGeometry();
  const positions = faces.flatMap(({ corners }) => corners(bounds).flat());
  const normals = faces.flatMap(({ normal }) =>
    Array.from({ length: 4 }, () => normal).flat(),
  );
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Float32Array(normals), 3),
  );
  geometry.setIndex(
    faces.flatMap((_, index) =>
      [0, 1, 2, 0, 2, 3].map((corner) => index * 4 + corner),
    ),
  );
  return geometry;
}

const THRESHOLD_HEIGHT_M = 0.005;
const MIN_DEPTH_M = 0.03;

export function elementDepth(
  { depthMm }: PlacedOpening,
  { thicknessM }: OpeningFrame,
): number {
  return Math.min(Math.max(depthMm / 1000, MIN_DEPTH_M), thicknessM);
}

export function threshold(
  frame: OpeningFrame,
  material: ElementMaterial,
  z0: number,
): Part[] {
  const { x0, x1, y0 } = frame;
  const y1 = y0 + THRESHOLD_HEIGHT_M;
  return recessed(frame, material, { x0, x1, y0, y1, z0, z1: 0 });
}

function clip(rect: Rect, frame: Rect): Rect | null {
  const x0 = Math.max(rect.x0, frame.x0);
  const x1 = Math.min(rect.x1, frame.x1);
  const y0 = Math.max(rect.y0, frame.y0);
  const y1 = Math.min(rect.y1, frame.y1);
  return x1 > x0 && y1 > y0 ? { x0, x1, y0, y1 } : null;
}

function boundaryFaces(rect: Rect, frame: Rect): Face[] {
  const sides: [Face, number][] = [
    ['left', rect.x0 - frame.x0],
    ['right', rect.x1 - frame.x1],
    ['bottom', rect.y0 - frame.y0],
    ['top', rect.y1 - frame.y1],
  ];
  return sides
    .filter(([, gap]) => Math.abs(gap) < BOUNDARY_TOLERANCE_M)
    .map(([face]) => face);
}

export function recessed(
  frame: OpeningFrame,
  material: ElementMaterial,
  bounds: Bounds,
): Part[] {
  const rect = clip(bounds, frame);
  if (!rect || bounds.z1 <= bounds.z0) return [];
  const omit: Face[] = ['back', ...boundaryFaces(rect, frame)];
  return [{ material, geometry: box({ ...bounds, ...rect }, omit) }];
}

export function hanging(
  frame: OpeningFrame,
  material: ElementMaterial,
  bounds: Bounds,
): Part[] {
  const rect = clip(bounds, frame);
  if (!rect || bounds.z1 <= bounds.z0) return [];
  return [{ material, geometry: box({ ...bounds, ...rect }, ['back']) }];
}

export function pane(frame: OpeningFrame, rect: Rect, z: number): Part[] {
  const clipped = clip(rect, frame);
  if (!clipped) return [];
  const geometry = box({ ...clipped, z0: z, z1: z }, [
    'back',
    'left',
    'right',
    'top',
    'bottom',
  ]);
  return [{ material: 'glass', geometry }];
}
