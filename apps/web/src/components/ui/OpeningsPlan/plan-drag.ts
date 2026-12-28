import type { PlacedOpening } from '@roomwise/calc-engine';

type Wall = PlacedOpening['wall'];

export type RoomSizeMm = { length: number; width: number };

export type RoomPoint = { x: number; y: number };

export type DragInput = {
  size: RoomSizeMm;
  point: RoomPoint;
  current: { wall: Wall; widthMm: number };
  grabMm: number;
};

const HYSTERESIS_MM = 150;
const STEP_MM = 50;
const FINE_STEP_MM = 10;
const ARROWS: Record<Wall, { more: string; less: string }> = {
  A: { more: 'ArrowUp', less: 'ArrowDown' },
  B: { more: 'ArrowRight', less: 'ArrowLeft' },
  C: { more: 'ArrowDown', less: 'ArrowUp' },
  D: { more: 'ArrowLeft', less: 'ArrowRight' },
};
const WALLS: readonly Wall[] = ['A', 'B', 'C', 'D'];

export function wallLength({ length, width }: RoomSizeMm, wall: Wall): number {
  return wall === 'A' || wall === 'C' ? width : length;
}

export function nudgeDelta(
  wall: Wall,
  key: string,
  shiftKey: boolean,
): number | null {
  const { more, less } = ARROWS[wall];
  if (key !== more && key !== less) return null;
  const step = shiftKey ? FINE_STEP_MM : STEP_MM;
  return key === more ? step : -step;
}

export function wallPoint(
  { length, width }: RoomSizeMm,
  wall: Wall,
  along: number,
): RoomPoint {
  switch (wall) {
    case 'A':
      return { x: 0, y: width - along };
    case 'B':
      return { x: along, y: 0 };
    case 'C':
      return { x: length, y: along };
    case 'D':
      return { x: length - along, y: width };
  }
}

function fromWall(size: RoomSizeMm, wall: Wall, { x, y }: RoomPoint) {
  const { length, width } = size;
  const [along, across] = {
    A: [width - y, x],
    B: [x, y],
    C: [y, length - x],
    D: [length - x, width - y],
  }[wall];
  const beyond = Math.max(-along, along - wallLength(size, wall), 0);
  return { along, distance: Math.hypot(across, beyond) };
}

export function dragTarget({ size, point, current, grabMm }: DragInput): {
  wall: Wall;
  offsetMm: number;
} {
  const distance = (wall: Wall) => fromWall(size, wall, point).distance;
  const nearest = WALLS.reduce((best, wall) =>
    distance(wall) < distance(best) ? wall : best,
  );
  const wall =
    distance(current.wall) - distance(nearest) >= HYSTERESIS_MM
      ? nearest
      : current.wall;
  const grab = wall === current.wall ? grabMm : current.widthMm / 2;
  const raw = fromWall(size, wall, point).along - grab;
  const stepped = Math.round(raw / STEP_MM) * STEP_MM;
  const last = Math.max(wallLength(size, wall) - current.widthMm, 0);
  return { wall, offsetMm: Math.min(Math.max(stepped, 0), last) };
}
