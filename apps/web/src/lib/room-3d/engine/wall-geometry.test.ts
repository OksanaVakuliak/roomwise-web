import type { PlacedOpening, Wall } from '@roomwise/calc-engine';
import {
  type BufferGeometry,
  Color,
  SRGBColorSpace,
  Triangle,
  Vector2,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { makeLivingRoomLayout } from '@/test/fixtures/elements';
import { normalShade, planeShadeAt, roomPlane } from '../geometry';
import { WALL_PLANES, wallCells } from '../wall-cells';
import { planeEuler } from './placement';
import {
  createWallEdgesGeometry,
  createWallGeometry,
  SEAM_OVERLAP_M,
} from './wall-geometry';

const room = { lengthM: 5, widthM: 4, heightM: 2.7 };
const layout = makeLivingRoomLayout();
const DEPTH_M = layout.wallThicknessMm / 1000;
const walls: Wall[] = ['A', 'B', 'C'];

function build(wall: Wall) {
  const spec = roomPlane(WALL_PLANES[wall], room);
  const openings = layout.openings.filter((opening) => opening.wall === wall);
  const cells = wallCells({
    lengthMm: spec.widthM * 1000,
    heightMm: spec.heightM * 1000,
    openings,
    wallThicknessMm: layout.wallThicknessMm,
  });
  return { spec, openings, cells, geometry: createWallGeometry(spec, cells) };
}

function vertices(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const color = geometry.getAttribute('color');
  return Array.from({ length: position.count }, (_, index) => ({
    point: new Vector3().fromBufferAttribute(position, index),
    uv: new Vector2(uv.getX(index), uv.getY(index)),
    shade: color.getX(index),
  }));
}

function triangles(geometry: BufferGeometry) {
  const all = vertices(geometry);
  return Array.from({ length: all.length / 3 }, (_, index) => {
    const corners = all.slice(index * 3, index * 3 + 3);
    const [a, b, c] = corners.map(({ point }) => point);
    const triangle = new Triangle(a, b, c);
    return {
      corners,
      area: triangle.getArea(),
      centre: triangle.getMidpoint(new Vector3()),
      normal: triangle.getNormal(new Vector3()),
    };
  });
}

function onFace({ corners }: ReturnType<typeof triangles>[number]) {
  return corners.every(({ point }) => Math.abs(point.z) < 1e-6);
}

function insideHole({ x, y }: Vector3, opening: PlacedOpening, widthM: number) {
  const x0 = opening.offsetMm / 1000 - widthM / 2;
  const x1 = x0 + opening.widthMm / 1000;
  const y0 = opening.bottomMm / 1000 - room.heightM / 2;
  const y1 = y0 + opening.heightMm / 1000;
  if (x <= x0 || x >= x1 || y <= y0 || y >= y1) return false;
  if (opening.kind !== 'ARCH') return true;
  const radius = (x1 - x0) / 2;
  const springY = y1 - radius;
  if (y <= springY) return true;
  const inner = radius * Math.cos(Math.PI / 48);
  return Math.hypot(x - (x0 + radius), y - springY) < inner;
}

function holeArea({ kind, widthMm, heightMm }: PlacedOpening) {
  const width = widthMm / 1000;
  const rect = (width * heightMm) / 1000;
  if (kind !== 'ARCH') return rect;
  return rect - (width * width) / 2 + (Math.PI * width * width) / 8;
}

function linear(value: number): number {
  return new Color().setRGB(value, value, value, SRGBColorSpace).r;
}

describe.each(walls)('wall %s geometry', (wall) => {
  const { spec, openings, cells, geometry } = build(wall);
  const all = triangles(geometry);
  const face = all.filter(onFace);
  const reveals = all.filter((triangle) => !onFace(triangle));
  const inHole = (point: Vector3) =>
    openings.some((opening) => insideHole(point, opening, spec.widthM));

  it('leaves the holes empty', () => {
    expect(face.length).toBeGreaterThan(0);
    expect(face.filter(({ centre }) => inHole(centre))).toEqual([]);
  });

  it('covers the wall area apart from the holes', () => {
    const covered = face.reduce((sum, { area }) => sum + area, 0);
    const expected =
      spec.widthM * spec.heightM -
      openings.reduce((sum, opening) => sum + holeArea(opening), 0);
    const hasArch = openings.some(({ kind }) => kind === 'ARCH');
    const seams = SEAM_OVERLAP_M * (spec.widthM + 2 * spec.heightM);
    expect(Math.abs(covered - expected)).toBeLessThan(
      (hasArch ? expected * 0.01 : 1e-5) + seams,
    );
  });

  it('reaches under the floor and the neighbouring walls but not over the top', () => {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    expect(box?.min.x).toBeCloseTo(-spec.widthM / 2 - SEAM_OVERLAP_M, 5);
    expect(box?.max.x).toBeCloseTo(spec.widthM / 2 + SEAM_OVERLAP_M, 5);
    expect(box?.min.y).toBeCloseTo(-spec.heightM / 2 - SEAM_OVERLAP_M, 5);
    expect(box?.max.y).toBeCloseTo(spec.heightM / 2, 5);
  });

  it('faces the room without degenerate triangles', () => {
    for (const { area, normal } of face) {
      expect(area).toBeGreaterThan(1e-9);
      expect(normal.z).toBeCloseTo(1);
    }
  });

  it('keeps the texture mapping and shading of a full wall', () => {
    for (const { point, uv, shade } of face.flatMap((t) => t.corners)) {
      expect(uv.x).toBeCloseTo((point.x + spec.widthM / 2) / spec.widthM);
      expect(uv.y).toBeCloseTo((point.y + spec.heightM / 2) / spec.heightM);
      expect(shade).toBeCloseTo(
        linear(planeShadeAt(spec, point.x, point.y)),
        4,
      );
    }
  });

  it('has no vertex in the middle of a neighbouring edge', () => {
    const points = face.flatMap((t) => t.corners.map(({ point }) => point));
    const edges = face.flatMap(({ corners }) =>
      corners.map(
        ({ point }, index) => [point, corners[(index + 1) % 3].point] as const,
      ),
    );
    const hanging = edges.filter(([from, to]) =>
      points.some(
        (point) =>
          point.distanceTo(from) > 1e-4 &&
          point.distanceTo(to) > 1e-4 &&
          point.distanceTo(from) + point.distanceTo(to) - from.distanceTo(to) <
            1e-7,
      ),
    );
    expect(hanging).toEqual([]);
  });

  it('turns the reveals into the hole, as deep as the wall', () => {
    expect(reveals.length).toBeGreaterThan(0);
    for (const { corners, centre, normal } of reveals) {
      for (const { point } of corners) {
        expect(point.z).toBeLessThanOrEqual(1e-6);
        expect(point.z).toBeGreaterThanOrEqual(-DEPTH_M - 1e-6);
      }
      expect(normal.z).toBeCloseTo(0);
      expect(inHole(centre.clone().addScaledVector(normal, 0.002))).toBe(true);
    }
  });

  it('draws one line per outline segment', () => {
    const edges = createWallEdgesGeometry(cells);
    expect(edges.getAttribute('position').count).toBe(cells.outline.length * 2);
  });
});

describe('reveals', () => {
  const { spec, geometry } = build('B');
  const deep = triangles(geometry)
    .filter((triangle) => !onFace(triangle))
    .map((triangle) => ({
      ...triangle,
      worldNormal: triangle.normal.clone().applyEuler(planeEuler(spec.id)),
    }));

  it('are shaded by the direction they face', () => {
    for (const { corners, worldNormal } of deep) {
      const expected = linear(normalShade(worldNormal.toArray()) * 0.9);
      for (const { shade } of corners) {
        expect(shade).toBeCloseTo(expected, 4);
      }
    }
  });

  it('continue the wall texture at real scale', () => {
    for (const { corners, normal } of deep) {
      for (const { point, uv } of corners) {
        const u =
          (point.x + spec.widthM / 2 - point.z * normal.x) / spec.widthM;
        const v =
          (point.y + spec.heightM / 2 - point.z * normal.y) / spec.heightM;
        expect(uv.x).toBeCloseTo(u);
        expect(uv.y).toBeCloseTo(v);
      }
    }
  });

  it('wrap the arc with the texture running along it', () => {
    const arch = build('A');
    const curved = triangles(arch.geometry).filter(
      (triangle) => !onFace(triangle) && Math.abs(triangle.normal.x) % 1 > 0.01,
    );
    const corners = curved.flatMap((triangle) => triangle.corners);
    const us = corners.map(({ uv }) => uv.x);
    expect((Math.max(...us) - Math.min(...us)) * arch.spec.widthM).toBeCloseTo(
      Math.PI * 0.5,
      1,
    );
    const depths = corners.map(
      ({ point, uv }) => uv.y * arch.spec.heightM + point.z - (2.1 - 0.5),
    );
    for (const spring of depths) expect(spring).toBeCloseTo(0);
  });
});
