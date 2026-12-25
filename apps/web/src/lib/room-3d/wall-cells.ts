import type { PlacedOpening, Wall } from '@roomwise/calc-engine';
import type { PlaneId, Segment3, Vec3 } from './geometry';

export type WallPlaneId = Exclude<PlaneId, 'floor' | 'ceiling'>;

export const WALL_PLANES: Record<Wall, WallPlaneId> = {
  A: 'wallLeft',
  B: 'wallBack',
  C: 'wallRight',
  D: 'wallFront',
};

export const ARCH_OUTLINE_SEGMENTS = 24;

export type WallOpening = Pick<
  PlacedOpening,
  'kind' | 'offsetMm' | 'bottomMm' | 'widthMm' | 'heightMm'
>;

export type WallInput = {
  lengthMm: number;
  heightMm: number;
  openings: readonly WallOpening[];
  wallThicknessMm: number;
};

export type Point2 = readonly [number, number];

export type CellRect = { x0: number; x1: number; y0: number; y1: number };

export type UvRect = { u0: number; u1: number; v0: number; v1: number };

export type WallCell = CellRect & { uv: UvRect };

export type ArchCurve = {
  centre: Point2;
  radiusX: number;
  radiusY: number;
};

export type ArchSpandrel = WallCell &
  ArchCurve & {
    springY: number;
    areaM2: number;
  };

export type FlatSide = 'left' | 'right' | 'top' | 'bottom';

export type FlatReveal = {
  side: FlatSide;
  position: Vec3;
  normal: Vec3;
  lengthM: number;
  depthM: number;
};

export type ArcReveal = ArchCurve & { side: 'arc'; depthM: number };

export type WallReveal = FlatReveal | ArcReveal;

export type WallCells = {
  cells: WallCell[];
  spandrels: ArchSpandrel[];
  reveals: WallReveal[];
  outline: Segment3[];
};

type WallSize = Pick<WallInput, 'lengthMm' | 'heightMm'>;

type Hole = CellRect & { arch: { springY: number; radiusY: number } | null };

type Edge = { side: FlatSide; from: Point2; to: Point2 };

const INWARD: Record<FlatSide, Vec3> = {
  left: [1, 0, 0],
  right: [-1, 0, 0],
  top: [0, -1, 0],
  bottom: [0, 1, 0],
};

function toLocal([x, y]: Point2, { lengthMm, heightMm }: WallSize): Point2 {
  return [(x - lengthMm / 2) / 1000, (y - heightMm / 2) / 1000];
}

function localRect({ x0, x1, y0, y1 }: CellRect, wall: WallSize): CellRect {
  const [left, bottom] = toLocal([x0, y0], wall);
  const [right, top] = toLocal([x1, y1], wall);
  return { x0: left, x1: right, y0: bottom, y1: top };
}

export function wallUv(
  [x, y]: Point2,
  lengthMm: number,
  heightMm: number,
): Point2 {
  const widthM = lengthMm / 1000;
  const heightM = heightMm / 1000;
  return [(x + widthM / 2) / widthM, (y + heightM / 2) / heightM];
}

function wallCell(rect: CellRect, wall: WallSize): WallCell {
  const local = localRect(rect, wall);
  const [u0, v0] = wallUv([local.x0, local.y0], wall.lengthMm, wall.heightMm);
  const [u1, v1] = wallUv([local.x1, local.y1], wall.lengthMm, wall.heightMm);
  return { ...local, uv: { u0, u1, v0, v1 } };
}

function toHole(opening: WallOpening, wall: WallSize): Hole {
  const x0 = Math.max(opening.offsetMm, 0);
  const x1 = Math.min(opening.offsetMm + opening.widthMm, wall.lengthMm);
  const y0 = Math.max(opening.bottomMm, 0);
  const y1 = Math.min(opening.bottomMm + opening.heightMm, wall.heightMm);
  if (opening.kind !== 'ARCH') {
    return { x0, x1, y0, y1, arch: null };
  }
  const radiusY = Math.min((x1 - x0) / 2, y1 - y0);
  return { x0, x1, y0, y1, arch: { springY: y1 - radiusY, radiusY } };
}

function wallHoles(input: WallInput): Hole[] {
  return input.openings
    .map((opening) => toHole(opening, input))
    .filter((hole) => hole.x1 > hole.x0 && hole.y1 > hole.y0)
    .sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);
}

function gaps(
  start: number,
  end: number,
  taken: readonly (readonly [number, number])[],
): [number, number][] {
  const free: [number, number][] = [];
  let cursor = start;
  for (const [from, to] of [...taken].sort((a, b) => a[0] - b[0])) {
    if (from > cursor) free.push([cursor, from]);
    cursor = Math.max(cursor, to);
  }
  if (end > cursor) free.push([cursor, end]);
  return free;
}

function cellRects({ lengthMm, heightMm }: WallSize, holes: Hole[]) {
  const stops = [
    ...new Set([0, lengthMm, ...holes.flatMap((hole) => [hole.x0, hole.x1])]),
  ].sort((a, b) => a - b);
  return stops.slice(1).flatMap((x1, index) => {
    const x0 = stops[index];
    const taken = holes
      .filter((hole) => hole.x0 < x1 && hole.x1 > x0)
      .map((hole) => [hole.y0, hole.y1] as const);
    return gaps(0, heightMm, taken).map(([y0, y1]) => ({ x0, x1, y0, y1 }));
  });
}

function archCurve(
  hole: Hole,
  springY: number,
  radiusY: number,
  wall: WallSize,
) {
  return {
    centre: toLocal([(hole.x0 + hole.x1) / 2, springY], wall),
    radiusX: (hole.x1 - hole.x0) / 2000,
    radiusY: radiusY / 1000,
  };
}

function spandrel(hole: Hole, wall: WallSize): ArchSpandrel[] {
  if (!hole.arch) return [];
  const { springY, radiusY } = hole.arch;
  const curve = archCurve(hole, springY, radiusY, wall);
  const box = wallCell({ ...hole, y0: springY }, wall);
  const boxArea = (box.x1 - box.x0) * (box.y1 - box.y0);
  const areaM2 = boxArea - (Math.PI * curve.radiusX * curve.radiusY) / 2;
  return [{ ...box, ...curve, springY: curve.centre[1], areaM2 }];
}

function holeEdges({ x0, x1, y0, y1, arch }: Hole): Edge[] {
  const sideTop = arch ? arch.springY : y1;
  const edges: Edge[] = [
    { side: 'left', from: [x0, y0], to: [x0, sideTop] },
    { side: 'right', from: [x1, y0], to: [x1, sideTop] },
  ];
  if (!arch) edges.push({ side: 'top', from: [x0, y1], to: [x1, y1] });
  if (y0 > 0) edges.push({ side: 'bottom', from: [x0, y0], to: [x1, y0] });
  return edges.filter(({ from, to }) => from[0] !== to[0] || from[1] !== to[1]);
}

function flatReveal(
  { side, from, to }: Edge,
  depthM: number,
  wall: WallSize,
): FlatReveal {
  const [x, y] = toLocal([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], wall);
  return {
    side,
    position: [x, y, -depthM / 2],
    normal: INWARD[side],
    lengthM: Math.hypot(to[0] - from[0], to[1] - from[1]) / 1000,
    depthM,
  };
}

function holeReveals(hole: Hole, input: WallInput): WallReveal[] {
  const depthM = input.wallThicknessMm / 1000;
  const flat = holeEdges(hole).map((edge) => flatReveal(edge, depthM, input));
  if (!hole.arch) return flat;
  const { springY, radiusY } = hole.arch;
  const curve = archCurve(hole, springY, radiusY, input);
  return [...flat, { side: 'arc', ...curve, depthM }];
}

function segment(from: Point2, to: Point2): Segment3 {
  return [
    [from[0], from[1], 0],
    [to[0], to[1], 0],
  ];
}

function wallContour(wall: WallSize, holes: Hole[]): Segment3[] {
  const { lengthMm, heightMm } = wall;
  const line = (from: Point2, to: Point2) =>
    segment(toLocal(from, wall), toLocal(to, wall));
  const doorways = holes
    .filter((hole) => hole.y0 === 0)
    .map((hole) => [hole.x0, hole.x1] as const);
  return [
    ...gaps(0, lengthMm, doorways).map(([from, to]) =>
      line([from, 0], [to, 0]),
    ),
    line([lengthMm, 0], [lengthMm, heightMm]),
    line([lengthMm, heightMm], [0, heightMm]),
    line([0, heightMm], [0, 0]),
  ];
}

function archSegments({ centre, radiusX, radiusY }: ArchCurve): Segment3[] {
  const point = (index: number): Point2 => {
    const angle = (Math.PI * index) / ARCH_OUTLINE_SEGMENTS;
    return [
      centre[0] + radiusX * Math.cos(angle),
      centre[1] + radiusY * Math.sin(angle),
    ];
  };
  return Array.from({ length: ARCH_OUTLINE_SEGMENTS }, (_, index) =>
    segment(point(index), point(index + 1)),
  );
}

function holeContour(hole: Hole, wall: WallSize): Segment3[] {
  const flat = holeEdges(hole).map(({ from, to }) =>
    segment(toLocal(from, wall), toLocal(to, wall)),
  );
  if (!hole.arch) return flat;
  const { springY, radiusY } = hole.arch;
  return [...flat, ...archSegments(archCurve(hole, springY, radiusY, wall))];
}

export function wallCells(input: WallInput): WallCells {
  const holes = wallHoles(input);
  return {
    cells: cellRects(input, holes).map((rect) => wallCell(rect, input)),
    spandrels: holes.flatMap((hole) => spandrel(hole, input)),
    reveals: holes.flatMap((hole) => holeReveals(hole, input)),
    outline: [
      ...wallContour(input, holes),
      ...holes.flatMap((hole) => holeContour(hole, input)),
    ],
  };
}
