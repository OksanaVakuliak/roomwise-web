import {
  type ElementKind,
  type PlacedOpening,
  type RoomElement,
  RoomElementsSchema,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import {
  elementTypeIds,
  makeDraftRoom,
  makeElementCatalog,
  pinnedRoomLayoutInput,
} from '@/test/fixtures';
import {
  isPinned,
  moveOpening,
  type PlaceResult,
  pinElement,
  pinRoom,
} from './place';
import { type LayoutRoom, roomLayout } from './room-layout';

const catalog = makeElementCatalog();
const bedroom = makeDraftRoom({
  roomTypeCode: 'BEDROOM',
  lengthM: 4,
  widthM: 3.5,
  heightM: 2.7,
});
const tight = { ...bedroom, lengthM: 1.2, widthM: 1.2, heightM: 2.2 };
const defaults = resolveRoomElements(
  { roomTypeCode: 'BEDROOM', elements: null },
  catalog,
);

const door = 'default:DOOR_INTERIOR:1';
const windowId = 'default:WINDOW:1';

const entry = (
  clientId: string,
  kind: ElementKind,
  extra: Partial<RoomElement> = {},
): RoomElement => ({
  clientId,
  typeId: elementTypeIds[kind],
  origin: 'ADDED',
  ...extra,
});

const at = (wall: PlacedOpening['wall'], offsetMm: number) => ({
  placement: { wall, offsetMm, bottomMm: 0 },
});

const openingsOf = (room: LayoutRoom) =>
  roomLayout(room, catalog)?.openings ?? [];

const openingOf = (room: LayoutRoom, clientId: string) =>
  openingsOf(room).find((opening) => opening.clientId === clientId);

const elementsOf = (result: PlaceResult): RoomElement[] => {
  if (!result.ok) throw new Error(result.reason);
  return result.elements;
};

const find = (elements: RoomElement[] | null, clientId: string) =>
  elements?.find((element) => element.clientId === clientId);

const refused = { ok: false, reason: 'NO_SPACE' };

describe('pinElement', () => {
  const [shown] = openingsOf(bedroom);

  it('writes the shown place and leaves size and swing as they were', () => {
    const element = entry(door, 'DOOR_INTERIOR', {
      size: { widthMm: 900, heightMm: 2100 },
      swing: { side: 'RIGHT', opens: 'OUT' },
    });
    expect(pinElement(element, shown)).toEqual({
      ...element,
      ...at('A', 100),
    });
  });

  it('records the size of a reduced opening', () => {
    const element = entry(door, 'DOOR_INTERIOR');
    const opening = { ...shown, widthMm: 700, reduced: true };
    expect(pinElement(element, opening)).toEqual({
      ...element,
      ...at('A', 100),
      size: { widthMm: 700, heightMm: 2000 },
    });
  });
});

describe('isPinned', () => {
  it('is true once any element has a place', () => {
    expect(isPinned(null)).toBe(false);
    expect(isPinned(defaults)).toBe(false);
    expect(isPinned(pinnedRoomLayoutInput.elements)).toBe(true);
  });
});

describe('pinRoom', () => {
  it('pins every shown opening where it is shown', () => {
    const elements = pinRoom(bedroom, catalog);
    expect(find(elements, door)?.placement).toEqual(at('A', 100).placement);
    expect(find(elements, windowId)?.placement).toEqual({
      wall: 'B',
      offsetMm: 1300,
      bottomMm: 850,
    });
    expect(find(elements, windowId)?.size).toBeUndefined();
    expect(openingsOf({ ...bedroom, elements })).toEqual(openingsOf(bedroom));
    expect(RoomElementsSchema.safeParse(elements).success).toBe(true);
    expect(bedroom.elements).toBeNull();
  });

  it('sizes reduced openings and leaves skipped ones and finishes', () => {
    const balcony = entry('added:BALCONY_BLOCK:1', 'BALCONY_BLOCK');
    const room = { ...tight, elements: [...defaults, balcony] };
    const before = structuredClone(room);
    const elements = pinRoom(room, catalog);
    expect(find(elements, windowId)?.size).toEqual({
      widthMm: 600,
      heightMm: 900,
    });
    expect(find(elements, balcony.clientId)).toEqual(balcony);
    expect(elements?.slice(2, -1)).toEqual(defaults.slice(2));
    expect(room).toEqual(before);
  });

  it('keeps a reduced window as it is after the room grows', () => {
    const elements = pinRoom(tight, catalog);
    expect(openingOf({ ...bedroom, elements }, windowId)).toMatchObject({
      wall: 'B',
      offsetMm: 300,
      widthMm: 600,
      heightMm: 900,
    });
  });

  it('is null without a layout', () => {
    expect(pinRoom({ ...bedroom, heightM: null }, catalog)).toBeNull();
    expect(pinRoom({ ...bedroom, roomTypeCode: null }, catalog)).toBeNull();
  });
});

describe('moveOpening', () => {
  it('moves the window to another wall at the exact place', () => {
    const elements = elementsOf(
      moveOpening(bedroom, windowId, { wall: 'C', offsetMm: 600 }, catalog, {
        exact: true,
      }),
    );
    const room = { ...bedroom, elements };
    expect(openingOf(room, windowId)).toMatchObject({
      wall: 'C',
      offsetMm: 600,
      bottomMm: 850,
      widthMm: 1400,
    });
    expect(openingOf(room, door)).toEqual(openingOf(bedroom, door));
    expect(isPinned(elements)).toBe(true);
    expect(bedroom.elements).toBeNull();
  });

  it('stops at the catalog gap when dropped onto a door', () => {
    const second = entry('added:WINDOW:1', 'WINDOW', at('D', 1000));
    const room = { ...bedroom, elements: [...defaults, second] };
    const others = (target: LayoutRoom) =>
      openingsOf(target).filter(({ clientId }) => clientId !== windowId);
    const elements = elementsOf(
      moveOpening(room, windowId, { wall: 'A', offsetMm: 0 }, catalog),
    );
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      wall: 'A',
      offsetMm: 1200,
    });
    expect(others({ ...room, elements })).toEqual(others(room));
  });

  it('refuses a taken place when it has to be exact', () => {
    const room = { ...bedroom, elements: structuredClone(defaults) };
    expect(
      moveOpening(room, windowId, { wall: 'A', offsetMm: 500 }, catalog, {
        exact: true,
      }),
    ).toEqual(refused);
    expect(room.elements).toEqual(defaults);
  });

  it('refuses a wall without space', () => {
    expect(
      moveOpening(tight, windowId, { wall: 'A', offsetMm: 100 }, catalog),
    ).toEqual(refused);
  });

  it('keeps height from the floor, size and swing', () => {
    const element = entry(windowId, 'WINDOW', {
      placement: { wall: 'B', offsetMm: 500, bottomMm: 900 },
      size: { widthMm: 1200, heightMm: 1400 },
      swing: { side: 'RIGHT', opens: 'IN' },
    });
    const room = { ...bedroom, elements: [element] };
    expect(
      elementsOf(
        moveOpening(room, windowId, { wall: 'D', offsetMm: 700 }, catalog),
      ),
    ).toEqual([
      { ...element, placement: { wall: 'D', offsetMm: 700, bottomMm: 900 } },
    ]);
  });

  describe('a skipped opening', () => {
    const blocker = entry(door, 'DOOR_INTERIOR', {
      ...at('A', 100),
      size: { widthMm: 600, heightMm: 2000 },
    });
    const sliding = entry('added:DOOR_SLIDING:1', 'DOOR_SLIDING', at('A', 100));
    const move = (room: LayoutRoom) =>
      find(
        elementsOf(
          moveOpening(
            room,
            sliding.clientId,
            { wall: 'C', offsetMm: 100 },
            catalog,
          ),
        ),
        sliding.clientId,
      );

    it('takes the catalog width when it fits', () => {
      const room = { ...tight, elements: [blocker, sliding] };
      expect(move(room)).toEqual({ ...sliding, ...at('C', 100) });
    });

    it('takes the smallest width and records it otherwise', () => {
      const room = { ...tight, widthM: 0.85, elements: [blocker, sliding] };
      expect(move(room)).toEqual({
        ...sliding,
        ...at('C', 100),
        size: { widthMm: 600, heightMm: 2000 },
      });
    });
  });

  it('keeps the chosen place over a skipped neighbour that wants it', () => {
    const size = { widthMm: 800, heightMm: 2000 };
    const moved = entry(door, 'DOOR_INTERIOR', { ...at('A', 600), size });
    const waiting = entry('added:DOOR_SLIDING:1', 'DOOR_SLIDING', {
      ...at('A', 100),
      size,
    });
    const room = { ...bedroom, widthM: 2, elements: [moved, waiting] };
    expect(openingsOf(room).map(({ clientId }) => clientId)).toEqual([door]);
    const elements = elementsOf(
      moveOpening(room, door, { wall: 'A', offsetMm: 100 }, catalog),
    );
    expect(openingOf({ ...room, elements }, door)).toMatchObject({
      wall: 'A',
      offsetMm: 100,
    });
    expect(find(elements, waiting.clientId)).toEqual(waiting);
  });

  it('refuses a place where the engine would not show the opening', () => {
    const room = { ...bedroom, heightM: 1.8 };
    expect(
      moveOpening(room, windowId, { wall: 'C', offsetMm: 600 }, catalog),
    ).toEqual(refused);
  });

  it('refuses an unknown id and a finish', () => {
    for (const clientId of ['added:ARCH:9', 'default:CASING:1']) {
      expect(
        moveOpening(bedroom, clientId, { wall: 'C', offsetMm: 600 }, catalog),
      ).toEqual(refused);
    }
  });

  it('refuses while there is no layout', () => {
    const room = { ...bedroom, lengthM: null };
    expect(
      moveOpening(room, windowId, { wall: 'C', offsetMm: 600 }, catalog),
    ).toEqual({ ok: false, reason: 'NO_SIZE' });
  });
});
