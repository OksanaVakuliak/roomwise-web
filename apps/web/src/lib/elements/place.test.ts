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
  nudgeOpening,
  openingSizes,
  type PlaceResult,
  pinElement,
  pinRoom,
  resizeOpening,
  type SizeResult,
  setBottom,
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

const sized = (result: SizeResult): RoomElement[] => {
  if (!result.ok) throw new Error(result.reason);
  expect(RoomElementsSchema.safeParse(result.elements).success).toBe(true);
  return result.elements;
};

const furnished = (...extra: RoomElement[]): LayoutRoom => ({
  ...bedroom,
  elements: [...structuredClone(defaults), ...extra],
});

const windowAt = (
  clientId: string,
  wall: PlacedOpening['wall'],
  offsetMm: number,
  widthMm = 600,
  heightMm = 1500,
  bottomMm = 850,
) =>
  entry(clientId, 'WINDOW', {
    placement: { wall, offsetMm, bottomMm },
    size: { widthMm, heightMm },
  });

const otherId = 'added:WINDOW:1';

const withWindow = (window: RoomElement, ...extra: RoomElement[]) => ({
  ...bedroom,
  elements: [
    ...defaults.filter((e) => e.clientId !== windowId),
    window,
    ...extra,
  ],
});

describe('openingSizes', () => {
  it('reads the shown sizes and the catalog limits', () => {
    expect(openingSizes(bedroom, windowId, catalog)).toEqual({
      widthMm: 1400,
      heightMm: 1500,
      bottomMm: 850,
      width: { min: 600, max: 2400 },
      height: { min: 900, max: 1800 },
      maxBottomMm: 1100,
    });
    expect(openingSizes(bedroom, door, catalog)).toMatchObject({
      widthMm: 800,
      bottomMm: 0,
      maxBottomMm: null,
    });
  });

  it('reads the recorded sizes of a skipped window', () => {
    const room = { ...furnished(windowAt(otherId, 'D', 300, 1000, 1800, 900)) };
    expect(
      openingSizes({ ...room, heightM: 2.4 }, otherId, catalog),
    ).toMatchObject({
      widthMm: 1000,
      heightMm: 1800,
      bottomMm: 900,
      maxBottomMm: 500,
    });
  });

  it('is null for a finish, an unknown id and a room without size', () => {
    expect(openingSizes(bedroom, 'default:CASING:1', catalog)).toBeNull();
    expect(openingSizes(bedroom, 'added:ARCH:9', catalog)).toBeNull();
    expect(
      openingSizes({ ...bedroom, widthM: null }, windowId, catalog),
    ).toBeNull();
  });
});

describe('resizeOpening', () => {
  const resize = (
    room: LayoutRoom,
    size: Parameters<typeof resizeOpening>[2],
    clientId = windowId,
  ) => resizeOpening(room, clientId, size, catalog);

  it('keeps the middle of the opening in place', () => {
    const elements = sized(resize(bedroom, { widthMm: 1800 }));
    expect(openingOf({ ...bedroom, elements }, windowId)).toMatchObject({
      wall: 'B',
      offsetMm: 1100,
      widthMm: 1800,
      heightMm: 1500,
    });
    expect(find(elements, windowId)?.size).toEqual({
      widthMm: 1800,
      heightMm: 1500,
    });
    expect(bedroom.elements).toBeNull();
  });

  it('shifts away from a corner', () => {
    const room = withWindow(windowAt(windowId, 'B', 300));
    const elements = sized(resize(room, { widthMm: 1400 }));
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      offsetMm: 300,
      widthMm: 1400,
    });
  });

  it('shifts away from a neighbour and leaves it as it was', () => {
    const room = furnished(windowAt(otherId, 'B', 3000));
    const elements = sized(resize(room, { widthMm: 1800 }));
    const next = { ...room, elements };
    expect(openingOf(next, windowId)).toMatchObject({
      offsetMm: 900,
      widthMm: 1800,
    });
    expect(openingOf(next, otherId)).toEqual(openingOf(room, otherId));
    expect(openingOf(next, door)).toEqual(openingOf(room, door));
  });

  it('names the catalog limits', () => {
    expect(resize(bedroom, { widthMm: 2500 })).toEqual({
      ok: false,
      reason: 'OUT_OF_RANGE',
      minMm: 600,
      maxMm: 2400,
    });
    expect(resize(bedroom, { heightMm: 800 })).toEqual({
      ok: false,
      reason: 'OUT_OF_RANGE',
      minMm: 900,
      maxMm: 1800,
    });
  });

  it('names the widest width the wall takes', () => {
    const room = withWindow(
      windowAt(windowId, 'B', 300),
      windowAt(otherId, 'B', 2005),
    );
    expect(resize(room, { widthMm: 1500 })).toEqual({
      ok: false,
      reason: 'NO_SPACE',
      widestMm: 1400,
    });
    const elements = sized(resize(room, { widthMm: 1400 }));
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      offsetMm: 300,
      widthMm: 1400,
    });
  });

  it('names the tallest height under the ceiling', () => {
    expect(resize(bedroom, { heightMm: 1800 })).toEqual({
      ok: false,
      reason: 'TOO_LOW',
      limitMm: 1750,
    });
    const elements = sized(resize(bedroom, { heightMm: 1750 }));
    expect(openingOf({ ...bedroom, elements }, windowId)).toMatchObject({
      widthMm: 1400,
      heightMm: 1750,
    });
  });

  it('has no limit when even the smallest height does not fit', () => {
    expect(resize({ ...bedroom, heightM: 1.8 }, { heightMm: 900 })).toEqual({
      ok: false,
      reason: 'TOO_LOW',
      limitMm: null,
    });
  });

  it('keeps the swing', () => {
    const swing = { side: 'RIGHT', opens: 'OUT' } as const;
    const room = {
      ...bedroom,
      elements: [entry(door, 'DOOR_INTERIOR', { ...at('A', 600), swing })],
    };
    const elements = sized(resize(room, { widthMm: 900 }, door));
    expect(find(elements, door)).toMatchObject({
      swing,
      size: { widthMm: 900, heightMm: 2000 },
      placement: { wall: 'A', offsetMm: 550, bottomMm: 0 },
    });
  });

  it('records only the size of a skipped opening without a place', () => {
    const room = { ...bedroom, heightM: 1.8 };
    const elements = sized(resize(room, { widthMm: 1000 }));
    expect(find(elements, windowId)).toEqual({
      ...defaults[1],
      size: { widthMm: 1000, heightMm: 900 },
    });
  });

  it('pins a skipped opening without a place once it shows', () => {
    const size = { widthMm: 1400, heightMm: 1800 };
    const room = withWindow(entry(windowId, 'WINDOW', { size }));
    const elements = sized(resize(room, { heightMm: 1500 }));
    expect(find(elements, windowId)?.placement).toEqual({
      wall: 'B',
      offsetMm: 1300,
      bottomMm: 850,
    });
  });

  it('refuses a width no wall takes for an opening without a place', () => {
    const balcony = entry('added:BALCONY_BLOCK:1', 'BALCONY_BLOCK');
    const room = { ...tight, elements: [...defaults, balcony] };
    expect(resize(room, { widthMm: 1300 }, balcony.clientId)).toEqual({
      ok: false,
      reason: 'NO_SPACE',
      widestMm: null,
    });
  });

  it.each([
    [[{ widthMm: 1800 }, { heightMm: 1400 }]],
    [[{ heightMm: 1400 }, { widthMm: 1800 }]],
  ])('mends a window too wide and too tall with %o', ([first, second]) => {
    const room = {
      ...withWindow(windowAt(windowId, 'B', 300, 2400, 1800, 800)),
      lengthM: 2.5,
      heightM: 2.4,
    };
    const half = { ...room, elements: sized(resize(room, first)) };
    expect(openingOf(half, windowId)).toBeUndefined();
    const elements = sized(resize(half, second));
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      offsetMm: 400,
      widthMm: 1800,
      heightMm: 1400,
    });
  });

  it('refuses a finish, an unknown id and a room without size', () => {
    for (const clientId of ['added:ARCH:9', 'default:CASING:1']) {
      const refusal = { ok: false, reason: 'NO_SPACE', widestMm: null };
      expect(resize(bedroom, { widthMm: 900 }, clientId)).toEqual(refusal);
      expect(setBottom(bedroom, clientId, 900, catalog)).toEqual(refusal);
    }
    const unsized = { ...bedroom, lengthM: null };
    const noSize = { ok: false, reason: 'NO_SIZE' };
    expect(resize(unsized, { widthMm: 900 })).toEqual(noSize);
    expect(setBottom(unsized, windowId, 900, catalog)).toEqual(noSize);
  });
});

describe('setBottom', () => {
  it('names the highest bottom under the ceiling', () => {
    const refusal = { ok: false, reason: 'TOO_LOW', limitMm: 1100 };
    expect(setBottom(bedroom, windowId, 1200, catalog)).toEqual(refusal);
    expect(setBottom(bedroom, windowId, -10, catalog)).toEqual(refusal);
    const elements = sized(setBottom(bedroom, windowId, 1100, catalog));
    expect(openingOf({ ...bedroom, elements }, windowId)).toMatchObject({
      bottomMm: 1100,
      offsetMm: 1300,
    });
  });

  it('is only for a window', () => {
    expect(setBottom(bedroom, door, 100, catalog)).toEqual({
      ok: false,
      reason: 'NO_SPACE',
      widestMm: null,
    });
  });

  it('makes a 180 by 140 window at 80 and keeps it through a smaller room', () => {
    const room = furnished(windowAt(otherId, 'D', 1000));
    const wide = {
      ...room,
      elements: sized(
        resizeOpening(room, windowId, { widthMm: 1800 }, catalog),
      ),
    };
    const short = {
      ...room,
      elements: sized(
        resizeOpening(wide, windowId, { heightMm: 1400 }, catalog),
      ),
    };
    const done = {
      ...room,
      elements: sized(setBottom(short, windowId, 800, catalog)),
    };
    const shown = {
      wall: 'B',
      offsetMm: 1100,
      widthMm: 1800,
      heightMm: 1400,
      bottomMm: 800,
    };
    expect(openingOf(done, windowId)).toMatchObject(shown);
    expect(openingOf(done, otherId)).toEqual(openingOf(room, otherId));
    expect(openingOf(done, door)).toEqual(openingOf(room, door));

    const low = { ...done, heightM: 2.2 };
    expect(openingOf(low, windowId)).toBeUndefined();
    const restored = { ...low, elements: pinRoom(low, catalog), heightM: 2.7 };
    expect(openingOf(restored, windowId)).toMatchObject(shown);
  });
});

describe('resizing next to other openings', () => {
  const other = 'added:WINDOW:1';
  const othersOf = (room: LayoutRoom, clientId: string) =>
    openingsOf(room).filter((opening) => opening.clientId !== clientId);

  it.each([
    ['height', { heightMm: 1300 }],
    ['bottom', 700],
  ] as const)(
    'brings a window back by its %s without moving the one that took its place',
    (_, change) => {
      const room = {
        ...bedroom,
        heightM: 2.3,
        elements: [
          windowAt(windowId, 'B', 1300),
          windowAt(other, 'B', 1300, 600, 1200),
        ],
      };
      expect(openingsOf(room).map(({ clientId }) => clientId)).toEqual([other]);
      const result =
        typeof change === 'number'
          ? setBottom(room, windowId, change, catalog)
          : resizeOpening(room, windowId, change, catalog);
      const next = { ...room, elements: sized(result) };
      expect(othersOf(next, windowId)).toEqual(othersOf(room, windowId));
      expect(openingOf(next, windowId)).toMatchObject({
        wall: 'B',
        offsetMm: 400,
      });
    },
  );

  it('refuses a height that would take the place of a shown opening', () => {
    const room = {
      ...bedroom,
      heightM: 2.3,
      elements: [
        windowAt(windowId, 'B', 1300),
        windowAt(other, 'B', 900, 2200, 1200),
      ],
    };
    expect(openingsOf(room).map(({ clientId }) => clientId)).toEqual([other]);
    expect(resizeOpening(room, windowId, { heightMm: 1300 }, catalog)).toEqual({
      ok: false,
      reason: 'BLOCKED',
    });
  });

  it('keeps the chosen place of a neighbour that gets space again', () => {
    const waiting = windowAt(other, 'B', 3000, 800);
    const room = {
      ...bedroom,
      lengthM: 3.2,
      elements: [windowAt(windowId, 'B', 300, 2400), waiting],
    };
    expect(openingOf(room, other)).toBeUndefined();
    const elements = sized(
      resizeOpening(room, windowId, { widthMm: 600 }, catalog),
    );
    expect(openingOf({ ...room, elements }, other)).toBeDefined();
    expect(find(elements, other)).toEqual(waiting);
  });

  it('records no size when only the bottom changes', () => {
    const elements = sized(setBottom(bedroom, windowId, 900, catalog));
    expect(find(elements, windowId)?.placement?.bottomMm).toBe(900);
    expect(find(elements, windowId)?.size).toBeUndefined();
    expect(
      openingOf({ ...bedroom, heightM: 2.3, elements }, windowId),
    ).toMatchObject({ heightMm: 900, reduced: true });
  });
});

describe('resizing a hidden opening without its own size', () => {
  const blocker = windowAt('added:WINDOW:1', 'B', 850, 2200);
  const pinnedWindow = (bottomMm: number) =>
    entry(windowId, 'WINDOW', {
      placement: { wall: 'B', offsetMm: 300, bottomMm },
    });

  it('keeps the width small enough to move to another wall', () => {
    const room = {
      ...bedroom,
      widthM: 1.4,
      elements: [blocker, pinnedWindow(850)],
    };
    expect(openingOf(room, windowId)).toBeUndefined();
    const elements = sized(
      resizeOpening(room, windowId, { heightMm: 1200 }, catalog),
    );
    expect(find(elements, windowId)?.size).toEqual({
      widthMm: 600,
      heightMm: 1200,
    });
    const moved = moveOpening(
      { ...room, elements },
      windowId,
      { wall: 'C', offsetMm: 300 },
      catalog,
    );
    expect(moved.ok).toBe(true);
  });

  it('keeps the tallest height that fits when the width changes', () => {
    const room = { ...bedroom, heightM: 2.5, elements: [pinnedWindow(1900)] };
    const elements = sized(
      resizeOpening(room, windowId, { widthMm: 1000 }, catalog),
    );
    expect(find(elements, windowId)?.size).toEqual({
      widthMm: 1000,
      heightMm: 900,
    });
    expect(
      openingSizes({ ...room, elements }, windowId, catalog)?.maxBottomMm,
    ).toBe(1500);
  });

  it('returns with the tallest height a new bottom leaves', () => {
    const room = { ...bedroom, heightM: 2.5, elements: [pinnedWindow(1900)] };
    const elements = sized(setBottom(room, windowId, 1000, catalog));
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      bottomMm: 1000,
      widthMm: 1400,
      heightMm: 1400,
    });
  });
});

describe('the limits of a new width', () => {
  it('stays on its side of a neighbour', () => {
    const room = {
      ...bedroom,
      lengthM: 6,
      elements: [
        windowAt(windowId, 'B', 300),
        entry(door, 'DOOR_INTERIOR', at('B', 1500)),
      ],
    };
    expect(resizeOpening(room, windowId, { widthMm: 1200 }, catalog)).toEqual({
      ok: false,
      reason: 'NO_SPACE',
      widestMm: 900,
    });
    const elements = sized(
      resizeOpening(room, windowId, { widthMm: 900 }, catalog),
    );
    expect(openingOf({ ...room, elements }, windowId)).toMatchObject({
      offsetMm: 300,
      widthMm: 900,
    });
  });

  it('names catalog limits in whole centimetres', () => {
    const odd = makeElementCatalog();
    for (const type of odd.types) {
      if (type.kind === 'WINDOW') {
        type.widthMm = { ...type.widthMm, min: 605, max: 2405 };
      }
    }
    expect(openingSizes(bedroom, windowId, odd)?.width).toEqual({
      min: 610,
      max: 2400,
    });
    expect(resizeOpening(bedroom, windowId, { widthMm: 2410 }, odd)).toEqual({
      ok: false,
      reason: 'OUT_OF_RANGE',
      minMm: 610,
      maxMm: 2400,
    });
  });
});

describe('a hidden window beside a neighbour', () => {
  it.each([850, 1000])('takes the free width at bottom %i', (bottomMm) => {
    const added = 'window-2';
    const elements = [
      entry(windowId, 'WINDOW', {
        origin: 'DEFAULT',
        placement: { wall: 'B', offsetMm: 1300, bottomMm: 1600 },
      }),
      entry(added, 'WINDOW', {
        size: { widthMm: 1400, heightMm: 1500 },
        placement: { wall: 'B', offsetMm: 1600, bottomMm: 850 },
      }),
    ];
    const room = { ...bedroom, heightM: 2.5, elements };
    expect(openingOf(room, windowId)).toBeUndefined();

    const result = setBottom(room, windowId, bottomMm, catalog);
    if (!result.ok) throw new Error(result.reason);
    const next = { ...room, elements: result.elements };
    expect(openingOf(next, windowId)).toMatchObject({
      widthMm: 1000,
      bottomMm,
    });
    expect(openingOf(next, added)).toMatchObject({
      offsetMm: 1600,
      widthMm: 1400,
    });
  });
});

describe('nudgeOpening', () => {
  const placedAt = (offsetMm: number) => ({
    ...bedroom,
    elements: [
      entry(door, 'DOOR_INTERIOR', at('A', 100)),
      entry(windowId, 'WINDOW', {
        placement: { wall: 'B', offsetMm, bottomMm: 850 },
      }),
    ],
  });
  const firstOffset = 300;
  const lastOffset = 2300;
  const nudged = (room: LayoutRoom, clientId: string, deltaMm: number) => {
    const result = nudgeOpening(room, clientId, deltaMm, catalog);
    if (!result?.ok) throw new Error('refused');
    return result.elements;
  };
  const offsetOf = (elements: RoomElement[], clientId: string) =>
    find(elements, clientId)?.placement?.offsetMm;

  it.each([50, -50, 10])('moves by a step of %i mm', (delta) => {
    const elements = nudged(placedAt(1000), windowId, delta);
    expect(offsetOf(elements, windowId)).toBe(1000 + delta);
  });

  it('leaves the other openings where they were', () => {
    const room = placedAt(1000);
    const elements = nudged(room, windowId, 50);
    expect(openingOf({ ...room, elements }, door)).toEqual(
      openingOf(room, door),
    );
  });

  it('lands on the limit when a step overshoots it', () => {
    const elements = nudged(placedAt(320), windowId, -50);
    expect(offsetOf(elements, windowId)).toBe(firstOffset);
  });

  it.each([
    ['start', firstOffset, -50],
    ['end', lastOffset, 50],
  ] as const)('refuses at the corner at the %s', (_, offset, delta) => {
    expect(nudgeOpening(placedAt(offset), windowId, delta, catalog)).toEqual({
      ok: false,
      neighbour: null,
    });
  });

  const second = 'added:WINDOW:2';
  const pair = () => ({
    ...bedroom,
    lengthM: 6,
    elements: [
      entry(windowId, 'WINDOW', {
        placement: { wall: 'B', offsetMm: 500, bottomMm: 850 },
      }),
      entry(second, 'WINDOW', {
        placement: { wall: 'B', offsetMm: 3500, bottomMm: 850 },
      }),
    ],
  });

  it.each([
    [windowId, second, 3500, 50],
    [second, windowId, 500, -50],
  ] as const)('refuses %s beside %s', (moving, other, towards, delta) => {
    const room = pair();
    const elements = elementsOf(
      moveOpening(room, moving, { wall: 'B', offsetMm: towards }, catalog),
    );
    const touching = { ...room, elements };
    expect(nudgeOpening(touching, moving, delta, catalog)).toEqual({
      ok: false,
      neighbour: openingOf(touching, other),
    });
  });

  it('is null for an opening that is not shown', () => {
    expect(nudgeOpening(bedroom, 'unknown', 50, catalog)).toBeNull();
    expect(
      nudgeOpening({ ...bedroom, heightM: null }, windowId, 50, catalog),
    ).toBeNull();
  });
});
