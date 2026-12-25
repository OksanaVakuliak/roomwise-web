import type { Wall } from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import { makeSceneColors } from '@/test/fixtures/scene-colors';
import { roomPlane, type Vec3 } from './geometry';
import {
  ARCH_OUTLINE_SEGMENTS,
  type CellRect,
  WALL_PLANES,
  type WallOpening,
  wallCells,
  wallUv,
} from './wall-cells';

const LENGTH = 4000;
const HEIGHT = 2700;
const THICKNESS = 200;

function opening(
  kind: WallOpening['kind'],
  offsetMm: number,
  bottomMm: number,
  widthMm: number,
  heightMm: number,
): WallOpening {
  return { kind, offsetMm, bottomMm, widthMm, heightMm };
}

const door = opening('DOOR_INTERIOR', 100, 0, 900, 2100);
const windowOpening = opening('WINDOW', 2000, 850, 1400, 1300);
const arch = opening('ARCH', 1000, 0, 1000, 2100);
const balcony = opening('BALCONY_BLOCK', 1500, 0, 1500, 2100);

function build(openings: WallOpening[]) {
  return wallCells({
    lengthMm: LENGTH,
    heightMm: HEIGHT,
    openings,
    wallThicknessMm: THICKNESS,
  });
}

function area({ x0, x1, y0, y1 }: CellRect) {
  return (x1 - x0) * (y1 - y0);
}

function overlap(a: CellRect, b: CellRect) {
  const width = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const height = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return width > 1e-9 && height > 1e-9;
}

const boxArea = ({ widthMm, heightMm }: WallOpening) =>
  (widthMm * heightMm) / 1e6;

const archHoleArea = 1 * 1.6 + (Math.PI * 0.5 * 0.5) / 2;

const layouts: [string, WallOpening[], number][] = [
  ['no openings', [], 0],
  ['a door', [door], boxArea(door)],
  ['a window', [windowOpening], boxArea(windowOpening)],
  [
    'a door and a window',
    [windowOpening, door],
    boxArea(door) + boxArea(windowOpening),
  ],
  ['an arch', [arch], archHoleArea],
  ['a balcony block', [balcony], boxArea(balcony)],
];

describe('wallCells areas', () => {
  it.each(layouts)('covers the wall around %s', (_, openings, holes) => {
    const { cells, spandrels } = build(openings);
    const covered =
      cells.reduce((sum, cell) => sum + area(cell), 0) +
      spandrels.reduce((sum, spandrel) => sum + spandrel.areaM2, 0);
    expect(covered).toBeCloseTo(4 * 2.7 - holes, 9);
  });

  it.each(layouts)('has no overlapping or empty pieces for %s', (_, list) => {
    const { cells, spandrels } = build(list);
    const pieces: CellRect[] = [...cells, ...spandrels];
    pieces.forEach((piece, index) => {
      expect(piece.x1 - piece.x0).toBeGreaterThan(0);
      expect(piece.y1 - piece.y0).toBeGreaterThan(0);
      for (const other of pieces.slice(index + 1)) {
        expect(overlap(piece, other)).toBe(false);
      }
    });
  });

  it('is one centred cell without openings', () => {
    expect(build([]).cells).toEqual([
      {
        x0: -2,
        x1: 2,
        y0: -1.35,
        y1: 1.35,
        uv: { u0: 0, u1: 1, v0: 0, v1: 1 },
      },
    ]);
  });

  it('puts no cell below an opening that touches the floor', () => {
    const { cells } = build([door]);
    const hole = { x0: -1.9, x1: -1, y0: -1.35, y1: 0.75 };
    expect(cells.some((cell) => overlap(cell, hole))).toBe(false);
    expect(cells).toHaveLength(3);
  });

  it('clips openings to the wall', () => {
    const { cells } = build([opening('WINDOW', 3500, 2000, 1000, 1000)]);
    expect(cells.reduce((sum, cell) => sum + area(cell), 0)).toBeCloseTo(
      4 * 2.7 - 0.5 * 0.7,
      9,
    );
  });
});

describe('wallCells texture mapping', () => {
  it.each(layouts)('takes UV from the whole wall for %s', (_, openings) => {
    const { cells, spandrels } = build(openings);
    for (const { x0, x1, y0, y1, uv } of [...cells, ...spandrels]) {
      expect(uv.u0).toBeCloseTo((x0 + 2) / 4, 9);
      expect(uv.u1).toBeCloseTo((x1 + 2) / 4, 9);
      expect(uv.v0).toBeCloseTo((y0 + 1.35) / 2.7, 9);
      expect(uv.v1).toBeCloseTo((y1 + 1.35) / 2.7, 9);
    }
  });

  it('matches UV on borders shared by neighbouring cells', () => {
    const { cells } = build([door, windowOpening]);
    let shared = 0;
    for (const left of cells) {
      for (const right of cells.filter((cell) => cell.x0 === left.x1)) {
        expect(right.uv.u0).toBe(left.uv.u1);
        shared++;
      }
      for (const above of cells.filter((cell) => cell.y0 === left.y1)) {
        if (above.x0 === left.x0) {
          expect(above.uv.v0).toBe(left.uv.v1);
        }
      }
    }
    expect(shared).toBeGreaterThan(0);
  });

  it('maps any point the way an uncut plane does', () => {
    expect(wallUv([0, 0], LENGTH, HEIGHT)).toEqual([0.5, 0.5]);
    expect(wallUv([-2, 1.35], LENGTH, HEIGHT)).toEqual([0, 1]);
  });
});

describe('wallCells arch', () => {
  it('tops the hole with a semicircle', () => {
    const [spandrel] = build([arch]).spandrels;
    expect(spandrel.centre[0]).toBeCloseTo(-0.5, 9);
    expect(spandrel.springY).toBeCloseTo(0.25, 9);
    expect(spandrel.centre[1]).toBe(spandrel.springY);
    expect(spandrel.radiusX).toBeCloseTo(0.5, 9);
    expect(spandrel.radiusY).toBeCloseTo(0.5, 9);
    expect(spandrel.y1).toBeCloseTo(0.75, 9);
    expect(spandrel.areaM2).toBeCloseTo(0.5 - (Math.PI * 0.25) / 2, 9);
  });

  it('flattens the curve when the arch is lower than its radius', () => {
    const low = opening('ARCH', 1000, 0, 1600, 500);
    const { spandrels, reveals, cells } = build([low]);
    expect(spandrels[0].radiusX).toBeCloseTo(0.8, 9);
    expect(spandrels[0].radiusY).toBeCloseTo(0.5, 9);
    expect(spandrels[0].springY).toBeCloseTo(-1.35, 9);
    expect(reveals.map((reveal) => reveal.side)).toEqual(['arc']);
    const covered =
      cells.reduce((sum, cell) => sum + area(cell), 0) + spandrels[0].areaM2;
    expect(covered).toBeCloseTo(4 * 2.7 - (Math.PI * 0.8 * 0.5) / 2, 9);
  });
});

describe('wallCells reveals', () => {
  it('lines a window on all four sides, away from the room', () => {
    const { reveals } = build([windowOpening]);
    expect(reveals).toEqual([
      {
        side: 'left',
        position: [0, 0.15, -0.1],
        normal: [1, 0, 0],
        lengthM: 1.3,
        depthM: 0.2,
      },
      {
        side: 'right',
        position: [1.4, 0.15, -0.1],
        normal: [-1, 0, 0],
        lengthM: 1.3,
        depthM: 0.2,
      },
      {
        side: 'top',
        position: [0.7, 0.8, -0.1],
        normal: [0, -1, 0],
        lengthM: 1.4,
        depthM: 0.2,
      },
      {
        side: 'bottom',
        position: [0.7, -0.5, -0.1],
        normal: [0, 1, 0],
        lengthM: 1.4,
        depthM: 0.2,
      },
    ]);
  });

  it('omits the threshold of a floor-level opening', () => {
    expect(build([door]).reveals.map((reveal) => reveal.side)).toEqual([
      'left',
      'right',
      'top',
    ]);
  });

  it('lines an arch with two sides and an arc', () => {
    const { reveals } = build([arch]);
    expect(reveals.map((reveal) => reveal.side)).toEqual([
      'left',
      'right',
      'arc',
    ]);
    expect(reveals[0]).toMatchObject({ lengthM: 1.6 });
    expect(reveals[2]).toMatchObject({
      centre: [-0.5, 0.25],
      radiusX: 0.5,
      radiusY: 0.5,
      depthM: 0.2,
    });
  });
});

describe('wallCells outline', () => {
  it('draws the wall contour without openings', () => {
    expect(build([]).outline).toEqual([
      [
        [-2, -1.35, 0],
        [2, -1.35, 0],
      ],
      [
        [2, -1.35, 0],
        [2, 1.35, 0],
      ],
      [
        [2, 1.35, 0],
        [-2, 1.35, 0],
      ],
      [
        [-2, 1.35, 0],
        [-2, -1.35, 0],
      ],
    ]);
  });

  it('breaks the floor line across a door and draws no threshold', () => {
    const { outline } = build([door]);
    const floor = outline.filter(([a, b]) => a[1] === -1.35 && b[1] === -1.35);
    expect(floor.map(([a, b]) => [a[0], b[0]])).toEqual([
      [-2, -1.9],
      [-1, 2],
    ]);
    expect(outline).toHaveLength(3 + 2 + 3);
  });

  it('closes a window contour and keeps the floor line whole', () => {
    expect(build([windowOpening]).outline).toHaveLength(4 + 4);
  });

  it('approximates the arch with a fixed number of segments', () => {
    const { outline } = build([arch]);
    expect(outline).toHaveLength(3 + 2 + 2 + ARCH_OUTLINE_SEGMENTS);
    const curve = outline.slice(-ARCH_OUTLINE_SEGMENTS);
    curve.forEach(([[x, y], end], index) => {
      expect(Math.hypot(x + 0.5, y - 0.25)).toBeCloseTo(0.5, 9);
      expect(y).toBeGreaterThanOrEqual(0.25);
      const next = curve[index + 1];
      if (next) {
        expect(next[0]).toEqual(end);
      }
    });
  });
});

describe('wall mapping', () => {
  const room = { lengthM: 4, widthM: 3, heightM: 2.7 };
  const corners: [Wall, number, Vec3, Vec3][] = [
    ['A', 3000, [-2, 0, 1.5], [-2, 0, -1.5]],
    ['B', 4000, [-2, 0, -1.5], [2, 0, -1.5]],
    ['C', 3000, [2, 0, -1.5], [2, 0, 1.5]],
    ['D', 4000, [2, 0, 1.5], [-2, 0, 1.5]],
  ];

  it('names the planes in the order of the walls', () => {
    expect(WALL_PLANES).toEqual({
      A: 'wallLeft',
      B: 'wallBack',
      C: 'wallRight',
      D: 'wallFront',
    });
  });

  it.each(corners)(
    'measures the offset on wall %s from the previous corner',
    async (wall, lengthMm, previous, next) => {
      const { createRoomMesh } = await import('./engine/room-mesh');
      const { mesh } = createRoomMesh(room, makeSceneColors()).planes[
        WALL_PLANES[wall]
      ];
      mesh.updateMatrixWorld(true);
      const world = ([x, y, z]: Vec3) =>
        mesh.localToWorld(mesh.position.clone().set(x, y, z)).toArray();
      const { reveals } = wallCells({
        lengthMm,
        heightMm: 2700,
        openings: [opening('DOOR_INTERIOR', 100, 0, 900, 2100)],
        wallThicknessMm: THICKNESS,
      });
      const towards = (distance: number) =>
        previous.map(
          (value, axis) =>
            value + ((next[axis] - value) * distance) / (lengthMm / 1000),
        );
      const [left, right] = reveals;
      if (left.side === 'arc' || right.side === 'arc') {
        throw new Error('expected flat reveals');
      }
      const normal = roomPlane(WALL_PLANES[wall], room).normal;
      for (const [reveal, distance] of [
        [left, 0.1],
        [right, 1],
      ] as const) {
        const [x, , z] = world([reveal.position[0], -1.35, 0]);
        expect(x).toBeCloseTo(towards(distance)[0], 9);
        expect(z).toBeCloseTo(towards(distance)[2], 9);
        const deep = world(reveal.position);
        const face = world([reveal.position[0], reveal.position[1], 0]);
        deep.forEach((value, axis) => {
          expect(value - face[axis]).toBeCloseTo(-normal[axis] * 0.1, 9);
        });
      }
    },
  );
});
