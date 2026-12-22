import type {
  OpeningKind,
  PlacedOpening,
  RoomLayout,
} from '@roomwise/calc-engine';
import { FrontSide } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  makeBathroomLayout,
  makeLivingRoomLayout,
} from '@/test/fixtures/elements';
import type { PlaneId } from '../../geometry';
import {
  createRoomElements,
  disposeRoomElements,
  setRoomElementsColors,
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
  THICKNESS,
  WALLS,
  wallBounds,
} from './testing';

const KINDS = (Object.keys(SIZES) as OpeningKind[]).filter((k) => k !== 'ARCH');
function layoutOf(...openings: PlacedOpening[]): RoomLayout {
  return {
    ...makeLivingRoomLayout(),
    openings,
    skirting: { floor: null, ceiling: null },
  };
}

function build(...openings: PlacedOpening[]) {
  return createRoomElements(layoutOf(...openings), ROOM, COLORS);
}

describe('opening elements', () => {
  describe.each(WALLS)('on wall %s', (wall) => {
    it.each(KINDS)('%s fills the opening', (kind) => {
      const { widthMm, heightMm, bottomMm } = SIZES[kind];
      const box = wallBounds(build(opening(kind, wall)), wall);

      expect(box.min.x).toBeCloseTo(OFFSET_MM / 1000, 3);
      expect(box.max.x).toBeCloseTo((OFFSET_MM + widthMm) / 1000, 3);
      expect(box.min.y).toBeCloseTo(bottomMm / 1000, 3);
      expect(box.max.y).toBeCloseTo((bottomMm + heightMm) / 1000, 3);
    });
  });

  it.each(['DOOR_INTERIOR', 'DOOR_ENTRANCE'] as const)(
    '%s stays inside the wall apart from the handle',
    (kind) => {
      const elements = build(opening(kind, 'B'));

      expect(wallBounds(elements, 'B').min.z).toBeGreaterThanOrEqual(
        -THICKNESS,
      );
      expect(wallBounds(elements, 'B', 'leaf').max.z).toBeLessThan(0);
      expect(wallBounds(elements, 'B').max.z).toBeLessThanOrEqual(0.05);
    },
  );

  it.each(['WINDOW', 'BALCONY_BLOCK'] as const)(
    '%s sits at the outer side of the wall',
    (kind) => {
      const elements = build(opening(kind, 'C'));

      expect(wallBounds(elements, 'C').min.z).toBeCloseTo(-THICKNESS, 3);
      expect(wallBounds(elements, 'C', 'glass').max.z).toBeLessThan(0);
      expect(wallBounds(elements, 'C').max.z).toBeLessThanOrEqual(0);
    },
  );

  it('hangs the sliding leaf on the room side', () => {
    const box = wallBounds(build(opening('DOOR_SLIDING', 'D')), 'D');

    expect(box.min.z).toBeCloseTo(0, 3);
  });

  it('winds every triangle along its normal', () => {
    const elements = build(
      ...KINDS.map((kind, index) => opening(kind, WALLS[index % WALLS.length])),
    );

    expectWoundAlongNormals(elements);
  });

  it('uses at most one mesh per material', () => {
    const elements = createRoomElements(makeLivingRoomLayout(), ROOM, COLORS);
    const materials = elements.meshes.map(({ material }) => material);

    expect(elements.meshes.length).toBeLessThanOrEqual(4);
    expect(new Set(materials).size).toBe(materials.length);
    expect(elements.group.children).toHaveLength(elements.meshes.length);
    for (const { mesh } of elements.meshes) {
      expect(mesh.material).toHaveLength(1);
      expect(mesh.material[0].side).toBe(FrontSide);
      expect(mesh.material[0].vertexColors).toBe(true);
    }
  });

  it('makes only the glass transparent', () => {
    const elements = createRoomElements(makeLivingRoomLayout(), ROOM, COLORS);
    const glass = meshOf(elements, 'glass').material[0];

    expect(glass.transparent).toBe(true);
    expect(glass.opacity).toBe(0.45);
    expect(glass.depthWrite).toBe(false);
    expect(meshOf(elements, 'frame').material[0].transparent).toBe(false);
  });

  it('shows only the groups of visible walls', () => {
    const elements = createRoomElements(makeLivingRoomLayout(), ROOM, COLORS);
    const frame = meshOf(elements, 'frame');
    const total = frame.geometry.getIndex()?.count ?? 0;
    expect(frame.geometry.groups).toEqual([
      { start: 0, count: total, materialIndex: 0 },
    ]);

    const show = (visible: PlaneId[]) =>
      setRoomElementsVisible(elements, visible);
    show(['floor', 'wallLeft', 'wallRight', 'wallFront']);
    const [left, right] = frame.geometry.groups;
    expect(frame.geometry.groups).toHaveLength(2);
    expect(left.start).toBe(0);
    expect(right.start).toBeGreaterThan(left.count);
    expect(right.start + right.count).toBe(total);

    const before = frame.geometry.groups[0];
    show(['wallFront', 'wallRight', 'ceiling', 'wallLeft']);
    expect(frame.geometry.groups[0]).toBe(before);

    show(['wallLeft']);
    expect(meshOf(elements, 'glass').visible).toBe(false);
    expect(frame.visible).toBe(true);

    show([]);
    expect(frame.visible).toBe(false);
    expect(frame.geometry.groups).toHaveLength(0);

    show(['wallLeft', 'wallBack', 'wallRight', 'wallFront']);
    expect(frame.visible).toBe(true);
    expect(frame.geometry.groups).toEqual([
      { start: 0, count: total, materialIndex: 0 },
    ]);
  });

  it('repaints the materials', () => {
    const elements = createRoomElements(makeBathroomLayout(), ROOM, COLORS);

    setRoomElementsColors(elements, {
      ...COLORS,
      elements: { ...COLORS.elements, leaf: '#123456' },
    });

    expect(meshOf(elements, 'leaf').material[0].color.getHexString()).toBe(
      '123456',
    );
  });

  it('disposes geometries and materials', () => {
    const elements = createRoomElements(makeLivingRoomLayout(), ROOM, COLORS);
    const disposed = vi.fn();
    for (const { mesh } of elements.meshes) {
      mesh.geometry.addEventListener('dispose', disposed);
      mesh.material[0].addEventListener('dispose', disposed);
    }
    const resources = elements.meshes.length * 2;

    disposeRoomElements(elements);

    expect(disposed).toHaveBeenCalledTimes(resources);
    expect(elements.group.children).toHaveLength(0);
  });

  it('builds nothing for an empty layout', () => {
    expect(build().meshes).toEqual([]);
  });

  it.each(['ARCH', 'DOOR_INTERIOR', 'BALCONY_BLOCK'] as const)(
    '%s gets a threshold up to the floor',
    (kind) => {
      const box = wallBounds(build(opening(kind, 'B')), 'B');

      expect(box.min.y).toBeCloseTo(0, 3);
      expect(box.max.z).toBeGreaterThanOrEqual(0);
    },
  );

  it.each(KINDS)('%s stays solid with a zero catalogue depth', (kind) => {
    const triangles = (depthMm: number) =>
      build(opening(kind, 'B', { depthMm })).meshes.map(
        ({ material, mesh }) => [material, mesh.geometry.getIndex()?.count],
      );

    expect(triangles(0)).toEqual(triangles(SIZES[kind].depthMm));
  });

  it('closes the floor in front of a floor-to-ceiling window', () => {
    const low = build(opening('WINDOW', 'B', { bottomMm: 0 }));

    expect(wallBounds(low, 'B').max.z).toBeCloseTo(0, 3);
    expect(wallBounds(build(opening('WINDOW', 'B')), 'B').max.z).toBeLessThan(
      0,
    );
  });

  it('leaves the arch open above the threshold', () => {
    const box = wallBounds(build(opening('ARCH', 'B')), 'B');

    expect(box.max.y - box.min.y).toBeLessThan(0.01);
  });

  it('builds a narrow window without a mullion', () => {
    const elements = build(opening('WINDOW', 'B', { widthMm: 600 }));
    const glass = meshOf(elements, 'glass');
    const box = wallBounds(elements, 'B');

    expect(glass.geometry.getIndex()?.count).toBe(6);
    expect(box.max.x - box.min.x).toBeCloseTo(0.6, 3);
  });

  it.each([
    [1400, 2],
    [2000, 3],
  ])('splits a %i mm window into %i panes', (widthMm, panes) => {
    const glass = meshOf(build(opening('WINDOW', 'B', { widthMm })), 'glass');

    expect(glass.geometry.getIndex()?.count).toBe(panes * 6);
  });

  it.each(KINDS)('%s survives a tiny opening', (kind) => {
    const tiny = opening(kind, 'B', { widthMm: 80, heightMm: 80 });
    const box = wallBounds(build(tiny), 'B');

    expect(box.min.x).toBeGreaterThanOrEqual(OFFSET_MM / 1000 - 0.001);
    expect(box.max.x).toBeLessThanOrEqual((OFFSET_MM + 80) / 1000 + 0.001);
    expect(box.max.y).toBeLessThanOrEqual((tiny.bottomMm + 80) / 1000 + 0.001);
  });
});
