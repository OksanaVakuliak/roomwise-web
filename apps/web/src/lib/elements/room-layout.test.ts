import type { ElementCatalog } from '@roomwise/calc-engine';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bedroomLayoutInput,
  makeBathroomLayout,
  makeBedroomLayout,
  makeDraftRoom,
  makeElementCatalog,
  withDefaultSwing,
} from '@/test/fixtures';
import {
  roomElementTypes,
  roomLayout,
  useRoomElementTypes,
  useRoomLayout,
} from './room-layout';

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
    expect(roomLayout(bedroom, catalog)).toEqual(
      withDefaultSwing(makeBedroomLayout()),
    );
  });

  it('takes the default set of the new type when the type changes', () => {
    const bathroom = {
      ...bedroom,
      roomTypeCode: 'BATHROOM' as const,
      lengthM: 2,
      widthM: 2,
      heightM: 2.5,
    };
    expect(roomLayout(bathroom, catalog)).toEqual(
      withDefaultSwing(makeBathroomLayout()),
    );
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

describe('roomElementTypes', () => {
  const ids = (types: ReturnType<typeof roomElementTypes>) =>
    types.map((type) => type.id);

  it('returns the types of the room in set order', () => {
    expect(ids(roomElementTypes(bedroom, catalog))).toEqual(
      bedroomLayoutInput.elements.map(({ typeId }) => typeId),
    );
  });

  it('takes only the casing chosen for the room', () => {
    const wide = makeElementCatalog();
    const casing = wide.types.find((type) => type.kind === 'CASING');
    const id = 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d2001';
    wide.types.push({ ...casing, id } as (typeof wide.types)[number]);
    const room = {
      ...bedroom,
      elements: [
        { clientId: 'added:CASING:1', typeId: id, origin: 'ADDED' as const },
      ],
    };
    expect(ids(roomElementTypes(room, wide))).toEqual([id]);
  });

  it('is empty without a catalog or a type', () => {
    expect(roomElementTypes(bedroom, undefined)).toEqual([]);
    expect(
      roomElementTypes({ ...bedroom, roomTypeCode: null }, catalog),
    ).toEqual([]);
  });
});

describe('useRoomElementTypes', () => {
  it('keeps the same list while dimensions change', () => {
    query.data = catalog;
    const { result, rerender } = renderHook(useRoomElementTypes, {
      initialProps: bedroom,
    });
    const first = result.current;
    rerender({ ...bedroom, lengthM: 6 });
    expect(result.current).toBe(first);
    expect(result.current).toHaveLength(6);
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
    expect(result.current).toEqual(withDefaultSwing(makeBedroomLayout()));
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
