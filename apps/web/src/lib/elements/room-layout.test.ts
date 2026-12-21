import type { ElementCatalog } from '@roomwise/calc-engine';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeBathroomLayout,
  makeBedroomLayout,
  makeDraftRoom,
  makeElementCatalog,
} from '@/test/fixtures';
import { roomLayout, useRoomLayout } from './room-layout';

const query = vi.hoisted(() => ({
  data: undefined as ElementCatalog | undefined,
}));

vi.mock('@/lib/api/elements', () => ({ useElementCatalog: () => query }));

const catalog = makeElementCatalog();
const bedroom = makeDraftRoom({
  roomTypeCode: 'BEDROOM',
  lengthM: 4,
  widthM: 3.5,
  heightM: 2.7,
});

const kinds = (layout: ReturnType<typeof roomLayout>) =>
  layout?.openings.map((opening) => opening.kind);

describe('roomLayout', () => {
  it('lays out the default set of the room type', () => {
    expect(roomLayout(bedroom, catalog)).toEqual(makeBedroomLayout());
  });

  it('takes the default set of the new type when the type changes', () => {
    const bathroom = {
      ...bedroom,
      roomTypeCode: 'BATHROOM' as const,
      lengthM: 2,
      widthM: 2,
      heightM: 2.5,
    };
    expect(roomLayout(bathroom, catalog)).toEqual(makeBathroomLayout());
  });

  it('keeps an empty set empty', () => {
    const layout = roomLayout({ ...bedroom, elements: [] }, catalog);
    expect(layout?.openings).toEqual([]);
    expect(layout?.skirting).toEqual({ floor: null, ceiling: null });
  });

  it('has no layout without a catalog, a type or a dimension', () => {
    expect(roomLayout(bedroom, undefined)).toBeNull();
    expect(roomLayout({ ...bedroom, roomTypeCode: null }, catalog)).toBeNull();
    for (const key of ['lengthM', 'widthM', 'heightM'] as const) {
      expect(roomLayout({ ...bedroom, [key]: null }, catalog)).toBeNull();
      expect(roomLayout({ ...bedroom, [key]: 0 }, catalog)).toBeNull();
    }
  });
});

describe('useRoomLayout', () => {
  beforeEach(() => {
    query.data = catalog;
  });

  it('returns null until the catalog arrives', () => {
    query.data = undefined;
    const { result, rerender } = renderHook(() => useRoomLayout(bedroom));
    expect(result.current).toBeNull();
    query.data = catalog;
    rerender();
    expect(result.current).toEqual(makeBedroomLayout());
  });

  it('keeps the same layout while unrelated room fields change', () => {
    const { result, rerender } = renderHook(useRoomLayout, {
      initialProps: bedroom,
    });
    const first = result.current;
    rerender({ ...bedroom, heatedFloor: true, selections: {} });
    expect(result.current).toBe(first);
  });

  it('recalculates when dimensions, type or elements change', () => {
    const { result, rerender } = renderHook(useRoomLayout, {
      initialProps: bedroom,
    });
    rerender({ ...bedroom, lengthM: 6 });
    expect(result.current?.walls.B.lengthMm).toBe(6000);
    rerender({ ...bedroom, roomTypeCode: 'BATHROOM' });
    expect(kinds(result.current)).toEqual(['DOOR_INTERIOR']);
    rerender({ ...bedroom, elements: [] });
    expect(kinds(result.current)).toEqual([]);
  });
});
