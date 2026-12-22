import type {
  PlacedOpening,
  RoomLayout,
  Skirting,
  Wall,
} from '@roomwise/calc-engine';
import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { elementTypeIds, makeLivingRoomLayout } from '@/test/fixtures/elements';
import { WALL_PLANES } from '../../wall-cells';
import {
  createRoomElements,
  type RoomElementsMesh,
  setRoomElementsVisible,
} from './index';
import {
  COLORS,
  expectWoundAlongNormals,
  meshOf,
  OFFSET_MM,
  opening,
  ROOM,
  SIZES,
  WALLS,
  wallFaces,
} from './testing';

const CASING = { widthMm: 70, depthMm: 10 };
const SILL = { depthMm: 250, thicknessMm: 30 };
const DOORS = ['DOOR_INTERIOR', 'DOOR_ENTRANCE', 'DOOR_SLIDING'] as const;
const NO_SKIRTING: RoomLayout['skirting'] = { floor: null, ceiling: null };

const WALL_M: Record<Wall, number> = { A: 4, B: 5, C: 4, D: 5 };

function layoutWith(
  openings: PlacedOpening[],
  skirting: RoomLayout['skirting'] = NO_SKIRTING,
): RoomLayout {
  return { ...makeLivingRoomLayout(), openings, skirting };
}

function build(
  openings: PlacedOpening[],
  skirting?: RoomLayout['skirting'],
): RoomElementsMesh {
  return createRoomElements(layoutWith(openings, skirting), ROOM, COLORS);
}

function living(): RoomElementsMesh {
  return createRoomElements(makeLivingRoomLayout(), ROOM, COLORS);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000 + 0;
}

function span({ min, max }: Box3) {
  return {
    x: [round(min.x), round(max.x)],
    y: [round(min.y), round(max.y)],
    z: [round(min.z), round(max.z)],
  };
}

function fronts(faces: Box3[]) {
  return faces
    .filter(({ min, max }) => max.z - min.z < 1e-6)
    .map(span)
    .sort((a, b) => a.x[0] - b.x[0] || a.y[0] - b.y[0]);
}

function union(faces: Box3[]): Box3 {
  return faces.reduce((total, face) => total.union(face), new Box3());
}

function addedFaces(
  wall: Wall,
  withIt: PlacedOpening,
  withoutIt: PlacedOpening,
): Box3[] {
  const key = (face: Box3) => JSON.stringify(span(face));
  const base = new Set(wallFaces(build([withoutIt]), wall).map(key));
  return wallFaces(build([withIt]), wall).filter(
    (face) => !base.has(key(face)),
  );
}

function skirtingRuns(elements: RoomElementsMesh, wall: Wall, level: number) {
  return fronts(wallFaces(elements, wall, 'skirting'))
    .filter(({ y }) => (level === 0 ? y[0] === 0 : y[1] === level))
    .map(({ x }) => x);
}

describe('skirting', () => {
  it('runs along the floor of every wall and stops at casings', () => {
    const elements = living();

    expect(skirtingRuns(elements, 'A', 0)).toEqual([
      [0, 0.03],
      [0.97, 1.2],
      [2.2, 4],
    ]);
    expect(skirtingRuns(elements, 'B', 0)).toEqual([[0, 5]]);
    expect(skirtingRuns(elements, 'C', 0)).toEqual([
      [0, 0.3],
      [1.8, 4],
    ]);
    expect(skirtingRuns(elements, 'D', 0)).toEqual([[0, 5]]);
  });

  it('has the height and depth of the catalogue item', () => {
    const faces = wallFaces(living(), 'D', 'skirting');
    const floor = union(faces.filter(({ max }) => max.y < 1));

    expect(span(floor)).toEqual({ x: [0, 5], y: [0, 0.06], z: [0, 0.015] });
  });

  it.each(WALLS)('runs under the whole ceiling of wall %s', (wall) => {
    const faces = wallFaces(living(), wall, 'skirting');
    const ceiling = union(faces.filter(({ min }) => min.y > 1));

    expect(span(ceiling)).toEqual({
      x: [0, WALL_M[wall]],
      y: [2.65, 2.7],
      z: [0, 0.03],
    });
  });

  it('keeps the passages of a door, an arch and a balcony block clear', () => {
    const { openings, skirting } = makeLivingRoomLayout();
    const elements = build(openings, skirting);

    for (const { wall, offsetMm, widthMm, bottomMm } of openings) {
      if (bottomMm > 0) continue;
      for (const [from, to] of skirtingRuns(elements, wall, 0)) {
        const overlap =
          Math.min(to, (offsetMm + widthMm) / 1000) -
          Math.max(from, offsetMm / 1000);
        expect(overlap).toBeLessThanOrEqual(0);
      }
    }
  });

  it('drops a run that the casing covers completely', () => {
    const door = opening('DOOR_INTERIOR', 'B', {
      offsetMm: 50,
      casing: CASING,
    });
    const elements = build([door], {
      floor: skirtingOf([{ wall: 'B', fromMm: 0, toMm: 50 }]),
      ceiling: null,
    });

    expect(elements.meshes.map(({ material }) => material)).not.toContain(
      'skirting',
    );
  });

  it('is clamped to the wall height', () => {
    const elements = build([], {
      floor: {
        ...skirtingOf([{ wall: 'B', fromMm: 0, toMm: 1000 }]),
        heightMm: 4000,
      },
      ceiling: null,
    });

    expect(span(union(wallFaces(elements, 'B'))).y).toEqual([0, 2.7]);
  });

  it('is absent without a skirting in the layout', () => {
    const elements = build(makeLivingRoomLayout().openings);

    expect(elements.meshes.map(({ material }) => material)).not.toContain(
      'skirting',
    );
  });
});

function skirtingOf(
  runs: NonNullable<Skirting>['runs'],
): NonNullable<Skirting> {
  return {
    typeId: elementTypeIds.SKIRTING_FLOOR,
    heightMm: 60,
    depthMm: 15,
    runs,
  };
}

describe('casing', () => {
  it.each(DOORS)('frames %s with three planks', (kind) => {
    const { widthMm, heightMm } = SIZES[kind];
    const left = OFFSET_MM / 1000;
    const right = (OFFSET_MM + widthMm) / 1000;
    const top = heightMm / 1000;
    const faces = addedFaces(
      'B',
      opening(kind, 'B', { casing: CASING }),
      opening(kind, 'B'),
    );

    expect(fronts(faces)).toEqual([
      {
        x: [round(left - 0.07), left],
        y: [0, top],
        z: [0.01, 0.01],
      },
      {
        x: [round(left - 0.07), round(right + 0.07)],
        y: [top, round(top + 0.07)],
        z: [0.01, 0.01],
      },
      {
        x: [right, round(right + 0.07)],
        y: [0, top],
        z: [0.01, 0.01],
      },
    ]);
    expect(span(union(faces)).z).toEqual([0, 0.01]);
    for (const face of faces) {
      for (const { x, y } of [face.min, face.max]) {
        const inside =
          x > left + 1e-6 && x < right - 1e-6 && y > 1e-6 && y < top - 1e-6;
        expect(inside).toBe(false);
      }
    }
  });

  it('is absent on an arch', () => {
    const { openings } = makeLivingRoomLayout();
    const arch = openings.filter(({ kind }) => kind === 'ARCH');

    expect(span(union(wallFaces(build(arch), 'A'))).y[1]).toBeLessThan(0.01);
  });

  it('is cut off at the corner of the wall', () => {
    const at = { offsetMm: 30 };
    const faces = addedFaces(
      'B',
      opening('DOOR_INTERIOR', 'B', { ...at, casing: CASING }),
      opening('DOOR_INTERIOR', 'B', at),
    );

    expect(span(union(faces))).toEqual({
      x: [0, 0.9],
      y: [0, 2.07],
      z: [0, 0.01],
    });
  });
});

describe('window sill', () => {
  const faces = () =>
    addedFaces(
      'B',
      opening('WINDOW', 'B', { sill: SILL }),
      opening('WINDOW', 'B'),
    );

  it('protrudes into the room at the bottom of the window', () => {
    const room = union(faces().filter(({ max }) => max.z > 1e-6));

    expect(span(room)).toEqual({
      x: [0.55, 2.05],
      y: [0.85, 0.88],
      z: [0, 0.25],
    });
  });

  it('covers the reveal back to the sash', () => {
    const recess = union(faces().filter(({ min }) => min.z < -1e-6));

    expect(span(recess)).toEqual({
      x: [0.6, 2],
      y: [0.88, 0.88],
      z: [-0.05, 0],
    });
  });

  it('lies on the parapet of the side part of a balcony block', () => {
    const added = addedFaces(
      'C',
      opening('BALCONY_BLOCK', 'C', { sill: SILL }),
      opening('BALCONY_BLOCK', 'C'),
    );

    expect(span(union(added))).toEqual({
      x: [1.36, 2.15],
      y: [0.82, 0.85],
      z: [-0.08, 0.25],
    });
    expect(span(union(added.filter(({ min }) => min.z < -1e-6))).x).toEqual([
      1.36, 2.1,
    ]);
  });

  it.each(['WINDOW', 'BALCONY_BLOCK'] as const)(
    'is left out of a tiny %s opening without room for it',
    (kind) => {
      const tiny = { widthMm: 80, heightMm: kind === 'WINDOW' ? 0 : 80 };
      const added = addedFaces(
        'B',
        opening(kind, 'B', { ...tiny, sill: SILL }),
        opening(kind, 'B', tiny),
      );

      expect(added).toEqual([]);
    },
  );
});

describe('finishes in the scene', () => {
  it('uses at most one mesh per material', () => {
    const elements = living();
    const materials = elements.meshes.map(({ material }) => material);

    expect(materials).toContain('skirting');
    expect(elements.meshes.length).toBeLessThanOrEqual(4);
    expect(new Set(materials).size).toBe(materials.length);
  });

  it('winds every triangle along its normal', () => {
    expectWoundAlongNormals(living());
  });

  it('hides with its wall', () => {
    const elements = living();
    const skirting = meshOf(elements, 'skirting');
    const range = elements.meshes
      .find(({ material }) => material === 'skirting')
      ?.ranges.find(({ wall }) => wall === WALL_PLANES.A);

    setRoomElementsVisible(elements, [WALL_PLANES.A]);
    expect(skirting.geometry.groups).toEqual([
      { start: range?.start, count: range?.count, materialIndex: 0 },
    ]);

    setRoomElementsVisible(elements, []);
    for (const { mesh } of elements.meshes) expect(mesh.visible).toBe(false);
  });
});
