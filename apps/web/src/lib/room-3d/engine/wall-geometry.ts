import {
  BufferAttribute,
  BufferGeometry,
  Color,
  SRGBColorSpace,
  Vector3,
} from 'three';
import {
  bandStops,
  normalShade,
  type PlaneId,
  type PlaneSpec,
  planeShadeAt,
  type Vec3,
} from '../geometry';
import {
  ARCH_OUTLINE_SEGMENTS,
  type ArchCurve,
  type ArchSpandrel,
  type ArcReveal,
  type FlatReveal,
  type Point2,
  type WallCell,
  type WallCells,
  type WallReveal,
} from '../wall-cells';
import { planeEuler } from './placement';

const REVEAL_SHADE = 0.9;
const STOP_EPSILON = 1e-6;
export const SEAM_OVERLAP_M = 0.002;

type Vertex = { position: Vec3; uv: Point2; shade: number };

type Stops = { xs: number[]; ys: number[] };

type RevealEnd = {
  point: Point2;
  normal: Point2;
  u: number;
  v: number;
  drift: Point2;
};

function uniqueStops(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter(
    (value, index) => index === 0 || value - sorted[index - 1] > STOP_EPSILON,
  );
}

function within(stops: number[], from: number, to: number): number[] {
  return stops.filter(
    (stop) => stop >= from - STOP_EPSILON && stop <= to + STOP_EPSILON,
  );
}

function arcPoint(
  { centre, radiusX, radiusY }: ArchCurve,
  index: number,
): Point2 {
  const angle = (Math.PI * index) / ARCH_OUTLINE_SEGMENTS;
  return [
    centre[0] + radiusX * Math.cos(angle),
    centre[1] + radiusY * Math.sin(angle),
  ];
}

function arcPoints(curve: ArchCurve): Point2[] {
  return Array.from({ length: ARCH_OUTLINE_SEGMENTS + 1 }, (_, index) =>
    arcPoint(curve, index),
  );
}

function wallStops(spec: PlaneSpec, { cells, spandrels }: WallCells): Stops {
  const rects = [...cells, ...spandrels];
  return {
    xs: uniqueStops([
      ...bandStops(spec.widthM),
      ...rects.flatMap(({ x0, x1 }) => [x0, x1]),
      ...spandrels.flatMap((spandrel) => arcPoints(spandrel).map(([x]) => x)),
    ]),
    ys: uniqueStops([
      ...bandStops(spec.heightM),
      ...rects.flatMap(({ y0, y1 }) => [y0, y1]),
      ...spandrels.map(({ springY }) => springY),
    ]),
  };
}

function wallUvAt(spec: PlaneSpec, [x, y]: Point2): Point2 {
  return [
    (x + spec.widthM / 2) / spec.widthM,
    (y + spec.heightM / 2) / spec.heightM,
  ];
}

function overlapSeam({ widthM, heightM }: PlaneSpec, x: number, y: number) {
  const onSide = widthM / 2 - Math.abs(x) < STOP_EPSILON;
  const onFloor = y + heightM / 2 < STOP_EPSILON;
  return [
    onSide ? x + Math.sign(x) * SEAM_OVERLAP_M : x,
    onFloor ? y - SEAM_OVERLAP_M : y,
  ] as const;
}

function faceVertex(spec: PlaneSpec, x: number, y: number): Vertex {
  return {
    position: [...overlapSeam(spec, x, y), 0],
    uv: wallUvAt(spec, [x, y]),
    shade: planeShadeAt(spec, x, y),
  };
}

function column(ys: number[], bottom: number, top: number): number[] {
  if (bottom >= top - STOP_EPSILON) return [top];
  const inner = ys.filter(
    (y) => y > bottom + STOP_EPSILON && y < top - STOP_EPSILON,
  );
  return [bottom, ...inner, top];
}

function stitch(left: Vertex[], right: Vertex[]): Vertex[] {
  const triangles: Vertex[] = [];
  let l = 0;
  let r = 0;
  while (l < left.length - 1 || r < right.length - 1) {
    const climbLeft =
      r === right.length - 1 ||
      (l < left.length - 1 &&
        left[l + 1].position[1] < right[r + 1].position[1]);
    const next = climbLeft ? left[l + 1] : right[r + 1];
    triangles.push(left[l], right[r], next);
    if (climbLeft) l++;
    else r++;
  }
  return triangles;
}

function strips(
  spec: PlaneSpec,
  { xs, ys }: Stops,
  { x0, x1, y1 }: WallCell,
  bottomAt: (x: number) => number,
): Vertex[] {
  const columns = within(xs, x0, x1).map((x) =>
    column(ys, bottomAt(x), y1).map((y) => faceVertex(spec, x, y)),
  );
  return columns
    .slice(1)
    .flatMap((right, index) => stitch(columns[index], right));
}

function chordHeight(points: Point2[], x: number): number {
  const end = points.findIndex(([pointX]) => pointX <= x);
  const index = end === -1 ? points.length - 1 : Math.max(end, 1);
  const [fromX, fromY] = points[index - 1];
  const [toX, toY] = points[index];
  const progress = Math.min(1, Math.max(0, (fromX - x) / (fromX - toX)));
  return fromY + (toY - fromY) * progress;
}

function spandrelVertices(
  spec: PlaneSpec,
  stops: Stops,
  spandrel: ArchSpandrel,
): Vertex[] {
  const points = arcPoints(spandrel);
  return strips(spec, stops, spandrel, (x) => chordHeight(points, x));
}

function revealShade(plane: PlaneId, [x, y]: Point2): number {
  const world = new Vector3(x, y, 0).applyEuler(planeEuler(plane));
  return normalShade(world.toArray()) * REVEAL_SHADE;
}

function revealVertex(
  spec: PlaneSpec,
  { point, normal, u, v, drift }: RevealEnd,
  distance: number,
): Vertex {
  return {
    position: [point[0], point[1], -distance],
    uv: [
      u + (drift[0] * distance) / spec.widthM,
      v + (drift[1] * distance) / spec.heightM,
    ],
    shade: revealShade(spec.id, normal),
  };
}

function extrude(
  spec: PlaneSpec,
  from: RevealEnd,
  to: RevealEnd,
  depthM: number,
): Vertex[] {
  const nearFrom = revealVertex(spec, from, 0);
  const nearTo = revealVertex(spec, to, 0);
  const farFrom = revealVertex(spec, from, depthM);
  const farTo = revealVertex(spec, to, depthM);
  return [nearFrom, nearTo, farTo, nearFrom, farTo, farFrom];
}

function flatVertices(
  spec: PlaneSpec,
  { xs, ys }: Stops,
  { position, normal: [normalX, normalY], lengthM, depthM }: FlatReveal,
): Vertex[] {
  const [x, y] = position;
  const half = lengthM / 2;
  const normal: Point2 = [normalX, normalY];
  const points: Point2[] =
    normalX === 0
      ? within(xs, x - half, x + half).map((stop) => [stop, y])
      : within(ys, y - half, y + half).map((stop) => [x, stop]);
  if (normalY - normalX < 0) points.reverse();
  const ends = points.map((point): RevealEnd => {
    const [u, v] = wallUvAt(spec, point);
    return { point, normal, u, v, drift: normal };
  });
  return ends
    .slice(1)
    .flatMap((to, index) => extrude(spec, ends[index], to, depthM));
}

function arcVertices(spec: PlaneSpec, reveal: ArcReveal): Vertex[] {
  const points = arcPoints(reveal);
  const [startU, springV] = wallUvAt(spec, points[0]);
  let travelled = 0;
  const ends = points.map((point, index): RevealEnd => {
    const previous = points[index - 1] ?? point;
    travelled += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    const dx = reveal.centre[0] - point[0];
    const dy = reveal.centre[1] - point[1];
    const length = Math.hypot(dx, dy);
    return {
      point,
      normal: [dx / length, dy / length],
      u: startU + travelled / spec.widthM,
      v: springV,
      drift: [0, 1],
    };
  });
  return ends
    .slice(1)
    .flatMap((to, index) => extrude(spec, ends[index], to, reveal.depthM));
}

function revealVertices(
  spec: PlaneSpec,
  stops: Stops,
  reveal: WallReveal,
): Vertex[] {
  return reveal.side === 'arc'
    ? arcVertices(spec, reveal)
    : flatVertices(spec, stops, reveal);
}

function toGeometry(vertices: Vertex[]): BufferGeometry {
  const positions = new Float32Array(vertices.length * 3);
  const uvs = new Float32Array(vertices.length * 2);
  const colors = new Float32Array(vertices.length * 3);
  const color = new Color();
  vertices.forEach(({ position, uv, shade }, index) => {
    color.setRGB(shade, shade, shade, SRGBColorSpace);
    positions.set(position, index * 3);
    uvs.set(uv, index * 2);
    colors.set([color.r, color.g, color.b], index * 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

export function createWallGeometry(
  spec: PlaneSpec,
  cells: WallCells,
): BufferGeometry {
  const stops = wallStops(spec, cells);
  return toGeometry([
    ...cells.cells.flatMap((cell) => strips(spec, stops, cell, () => cell.y0)),
    ...cells.spandrels.flatMap((spandrel) =>
      spandrelVertices(spec, stops, spandrel),
    ),
    ...cells.reveals.flatMap((reveal) => revealVertices(spec, stops, reveal)),
  ]);
}

export function createWallEdgesGeometry({
  outline,
}: WallCells): BufferGeometry {
  const positions = new Float32Array(outline.flat(2));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}
