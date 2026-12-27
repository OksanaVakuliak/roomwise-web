import {
  type ElementKind,
  MAX_ROOM_ELEMENTS,
  type RoomElement,
  RoomElementsSchema,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import {
  elementTypeIds,
  makeDraftRoom,
  makeElementCatalog,
} from '@/test/fixtures';
import {
  addElement,
  type EditResult,
  elementsOfKind,
  removeElement,
  setOpeningCount,
  toggleFinish,
} from './edit';
import { moveOpening, pinRoom } from './place';
import { roomLayout } from './room-layout';

const catalog = makeElementCatalog();
const bedroom = makeDraftRoom({
  roomTypeCode: 'BEDROOM',
  lengthM: 4,
  widthM: 3.5,
  heightM: 2.7,
});
const defaults = resolveRoomElements(
  { roomTypeCode: 'BEDROOM', elements: null },
  catalog,
);
const tight = { ...bedroom, lengthM: 1.2, widthM: 1.2, heightM: 2.2 };

const elementsOf = (result: EditResult): RoomElement[] => {
  if (!result.ok) throw new Error(result.reason);
  return result.elements;
};

const entry = (clientId: string, kind: ElementKind): RoomElement => ({
  clientId,
  typeId: elementTypeIds[kind],
  origin: 'ADDED',
});

const unknown: RoomElement = {
  clientId: 'added:WINDOW:1',
  typeId: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d9999',
  origin: 'ADDED',
};

const full = Array.from({ length: MAX_ROOM_ELEMENTS }, (_, index) =>
  entry(`added:CASING:${index + 1}`, 'CASING'),
);

describe('elementsOfKind', () => {
  it('reads the default set while the room has none of its own', () => {
    expect(elementsOfKind(bedroom, 'WINDOW', catalog)).toEqual([
      defaults.find(({ clientId }) => clientId === 'default:WINDOW:1'),
    ]);
    expect(elementsOfKind(bedroom, 'ARCH', catalog)).toEqual([]);
  });

  it('is empty without a room type and a set', () => {
    const room = { ...bedroom, roomTypeCode: null };
    expect(elementsOfKind(room, 'WINDOW', catalog)).toEqual([]);
  });
});

describe('addElement', () => {
  it('materialises the default set and appends the new entry', () => {
    expect(elementsOf(addElement(bedroom, 'WINDOW', catalog))).toEqual([
      ...defaults,
      entry('added:WINDOW:1', 'WINDOW'),
    ]);
  });

  it('takes the smallest free number for the client id', () => {
    const room = {
      ...bedroom,
      elements: [entry('added:WINDOW:2', 'WINDOW')],
    };
    const elements = elementsOf(addElement(room, 'WINDOW', catalog));
    expect(elements.map(({ clientId }) => clientId)).toEqual([
      'added:WINDOW:2',
      'added:WINDOW:1',
    ]);
  });

  it('keeps client ids unique after add, remove and add', () => {
    let elements = elementsOf(addElement(bedroom, 'WINDOW', catalog));
    elements = elementsOf(
      addElement({ ...bedroom, elements }, 'WINDOW', catalog),
    );
    elements = removeElement(
      { ...bedroom, elements },
      'added:WINDOW:1',
      catalog,
    );
    elements = elementsOf(
      addElement({ ...bedroom, elements }, 'WINDOW', catalog),
    );
    const ids = elements.map(({ clientId }) => clientId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(RoomElementsSchema.safeParse(elements).success).toBe(true);
  });

  it('refuses an opening without space and leaves the input alone', () => {
    const room = { ...tight, elements: structuredClone(defaults) };
    const before = structuredClone(room);
    expect(addElement(room, 'BALCONY_BLOCK', catalog)).toEqual({
      ok: false,
      reason: 'NO_SPACE',
    });
    expect(room).toEqual(before);
  });

  it('refuses an opening that is taller than the room allows', () => {
    const room = { ...bedroom, heightM: 1.8 };
    expect(addElement(room, 'WINDOW', catalog)).toEqual({
      ok: false,
      reason: 'TOO_LOW',
    });
  });

  it('refuses an opening while a size or the room type is missing', () => {
    const refusal = { ok: false, reason: 'NO_SIZE' };
    for (const key of ['lengthM', 'widthM', 'heightM'] as const) {
      const room = { ...bedroom, [key]: null };
      expect(addElement(room, 'WINDOW', catalog)).toEqual(refusal);
    }
    const untyped = { ...bedroom, roomTypeCode: null };
    expect(addElement(untyped, 'WINDOW', catalog)).toEqual(refusal);
  });

  it('adds a finish without room sizes', () => {
    const room = { ...bedroom, lengthM: null, elements: [] };
    expect(elementsOf(addElement(room, 'CASING', catalog))).toEqual([
      entry('added:CASING:1', 'CASING'),
    ]);
  });

  it('stops at the limit the schema allows', () => {
    const extra = entry('added:CASING:0', 'CASING');
    expect(RoomElementsSchema.safeParse(full).success).toBe(true);
    expect(RoomElementsSchema.safeParse([...full, extra]).success).toBe(false);
    const room = { ...bedroom, lengthM: null, elements: full };
    expect(addElement(room, 'WINDOW', catalog)).toEqual({
      ok: false,
      reason: 'LIMIT',
    });
  });

  it('does not invent a type the catalog does not have', () => {
    const bare = makeElementCatalog({ types: [] });
    const room = { ...bedroom, elements: [unknown] };
    expect(addElement(room, 'WINDOW', bare)).toEqual({
      ok: true,
      elements: [unknown],
    });
  });

  it('does not move the openings already placed', () => {
    let room = bedroom;
    let added = 0;
    let result = addElement(room, 'WINDOW', catalog);
    while (result.ok) {
      const previous = roomLayout(room, catalog)?.openings ?? [];
      room = { ...room, elements: result.elements };
      const openings = roomLayout(room, catalog)?.openings ?? [];
      expect(openings.slice(0, previous.length)).toEqual(previous);
      expect(openings).toHaveLength(previous.length + 1);
      added += 1;
      result = addElement(room, 'WINDOW', catalog);
    }
    expect(added).toBeGreaterThan(1);
    expect(result).toEqual({ ok: false, reason: 'NO_SPACE' });
    expect(RoomElementsSchema.safeParse(room.elements).success).toBe(true);
  });

  it('keeps entries whose type is missing from the catalog', () => {
    const room = { ...bedroom, elements: [unknown] };
    const elements = elementsOf(addElement(room, 'WINDOW', catalog));
    expect(elements).toEqual([unknown, entry('added:WINDOW:2', 'WINDOW')]);
  });
});

describe('a pinned room', () => {
  const moved = moveOpening(
    bedroom,
    'default:WINDOW:1',
    { wall: 'C', offsetMm: 600 },
    catalog,
  );
  const pinned = { ...bedroom, elements: elementsOf(moved) };
  const openingsOf = (elements: RoomElement[]) =>
    roomLayout({ ...pinned, elements }, catalog)?.openings ?? [];

  it('pins a new opening where it appears and shifts nothing', () => {
    const elements = elementsOf(addElement(pinned, 'WINDOW', catalog));
    const openings = openingsOf(elements);
    const added = openings.at(-1);
    expect(openings.slice(0, -1)).toEqual(openingsOf(pinned.elements));
    expect(elements.slice(0, -1)).toEqual(pinned.elements);
    expect(elements.at(-1)).toEqual({
      ...entry('added:WINDOW:1', 'WINDOW'),
      placement: {
        wall: added?.wall,
        offsetMm: added?.offsetMm,
        bottomMm: added?.bottomMm,
      },
    });
  });

  it('records the size of a new opening that had to shrink', () => {
    const elements = pinRoom({ ...tight, elements: [defaults[0]] }, catalog);
    const result = addElement({ ...tight, elements }, 'WINDOW', catalog);
    expect(elementsOf(result).at(-1)).toEqual({
      ...entry('added:WINDOW:1', 'WINDOW'),
      placement: { wall: 'B', offsetMm: 300, bottomMm: 850 },
      size: { widthMm: 600, heightMm: 900 },
    });
  });

  it('pins the openings that were still automatic, so they stay', () => {
    const loose = entry('added:WINDOW:1', 'WINDOW');
    const room = { ...pinned, elements: [...pinned.elements, loose] };
    const elements = elementsOf(addElement(room, 'WINDOW', catalog));
    expect(openingsOf(elements).slice(0, -1)).toEqual(
      openingsOf(room.elements),
    );
  });

  it('removes the opening added last when the count goes down', () => {
    const up = elementsOf(setOpeningCount(pinned, 'WINDOW', 3, catalog));
    const room = { ...pinned, elements: up };
    const down = elementsOf(setOpeningCount(room, 'WINDOW', 2, catalog));
    expect(down).toEqual(up.slice(0, -1));
  });
});

describe('removeElement', () => {
  it('removes one entry from the materialised set', () => {
    expect(removeElement(bedroom, 'default:WINDOW:1', catalog)).toEqual(
      defaults.filter(({ clientId }) => clientId !== 'default:WINDOW:1'),
    );
    expect(bedroom.elements).toBeNull();
  });

  it('works without room sizes and keeps unknown types', () => {
    const elements = [unknown, entry('added:ARCH:1', 'ARCH')];
    const room = { ...bedroom, heightM: null, elements };
    expect(removeElement(room, 'added:ARCH:1', catalog)).toEqual([unknown]);
    expect(elements).toHaveLength(2);
  });
});

describe('setOpeningCount', () => {
  for (const kind of ['DOOR_INTERIOR', 'WINDOW'] as const) {
    it(`raises and lowers the count of ${kind}`, () => {
      const up = elementsOf(setOpeningCount(bedroom, kind, 3, catalog));
      expect(up).toEqual([
        ...defaults,
        entry(`added:${kind}:1`, kind),
        entry(`added:${kind}:2`, kind),
      ]);
      const room = { ...bedroom, lengthM: null, elements: up };
      const down = elementsOf(setOpeningCount(room, kind, 1, catalog));
      expect(down).toEqual(defaults);
    });
  }

  it('leaves the set as it is for the same count', () => {
    expect(elementsOf(setOpeningCount(bedroom, 'WINDOW', 1, catalog))).toEqual(
      defaults,
    );
  });

  it('treats a negative count as zero', () => {
    const elements = elementsOf(
      setOpeningCount(bedroom, 'WINDOW', -2, catalog),
    );
    expect(elements).toEqual(
      defaults.filter(({ clientId }) => clientId !== 'default:WINDOW:1'),
    );
  });

  it('applies nothing when one of the additions is refused', () => {
    const room = { ...bedroom, elements: structuredClone(defaults) };
    expect(setOpeningCount(room, 'WINDOW', 40, catalog)).toEqual({
      ok: false,
      reason: 'NO_SPACE',
    });
    expect(room.elements).toEqual(defaults);
  });

  it('keeps the set when the catalog has no such type', () => {
    const bare = makeElementCatalog({ types: [] });
    const room = { ...bedroom, elements: [unknown] };
    expect(setOpeningCount(room, 'WINDOW', 3, bare)).toEqual({
      ok: true,
      elements: [unknown],
    });
  });
});

describe('toggleFinish', () => {
  it('leaves the set as it is when the finish is already on', () => {
    expect(elementsOf(toggleFinish(bedroom, 'CASING', true, catalog))).toEqual(
      defaults,
    );
  });

  it('removes every entry of the kind and adds it back', () => {
    const elements = [...defaults, entry('added:CASING:1', 'CASING'), unknown];
    const off = elementsOf(
      toggleFinish({ ...bedroom, elements }, 'CASING', false, catalog),
    );
    expect(off).toEqual(
      elements.filter(({ typeId }) => typeId !== elementTypeIds.CASING),
    );
    const on = elementsOf(
      toggleFinish({ ...bedroom, elements: off }, 'CASING', true, catalog),
    );
    expect(on).toEqual([...off, entry('added:CASING:1', 'CASING')]);
    expect(RoomElementsSchema.safeParse(on).success).toBe(true);
  });

  it('refuses to add a finish to a full set', () => {
    const room = { ...bedroom, elements: full };
    expect(toggleFinish(room, 'SKIRTING_FLOOR', true, catalog)).toEqual({
      ok: false,
      reason: 'LIMIT',
    });
  });
});
