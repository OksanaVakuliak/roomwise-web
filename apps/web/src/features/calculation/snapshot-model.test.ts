import { describe, expect, it } from 'vitest';
import {
  calculationIds,
  categoryIds,
  makeElementsVersionView,
  makePinnedRoomLayout,
  makePlacedVersionView,
  makeVersionView,
  pinnedRoomLayoutInput,
  productIds,
} from '@/test/fixtures';
import {
  snapshotProductNames,
  snapshotRooms,
  snapshotRoomViews,
  toSnapshotModel,
} from './snapshot-model';
import { isPublicId, parseVersionNumber } from './version-number';

describe('toSnapshotModel', () => {
  it('takes every name and sum from the snapshot lines', () => {
    const model = toSnapshotModel(makeVersionView());
    const [living, bathroom] = model.materials.rooms;

    expect(living?.name).toBe('Living room 1');
    expect(bathroom?.name).toBe('Bathroom 1');
    expect(living?.lines.map((line) => line.title)).toEqual([
      'Oak Natural Laminate',
      'Silk White Wall Paint',
    ]);
    expect(living?.lines[0]).toMatchObject({
      brand: 'Roomwise',
      category: 'Flooring',
      amountCents: 42000,
      amountUahKopecks: 1871029,
    });
    expect(model.materials.balcony?.lines[0]?.title).toBe('Balcony tiles');
    expect(model.engineering.lines.map((line) => line.title)).toEqual([
      'Electrical wiring',
      'Air conditioner',
    ]);
    expect(model.additional.lines[0]?.title).toBe('Design project');
  });

  it('carries the unallocated share warnings of the snapshot into the room', () => {
    const base = makeVersionView();
    const roomClientId = base.rooms[0]?.clientId ?? '';
    const model = toSnapshotModel(
      makeVersionView({
        warnings: [
          {
            code: 'AREA_SHARE_UNALLOCATED',
            params: { roomClientId, surface: 'FLOOR', percent: 20, sqm: 4 },
          },
        ],
      }),
    );

    expect(model.materials.rooms[0]?.warnings).toHaveLength(1);
    expect(model.materials.rooms[1]?.warnings).toEqual([]);
  });

  it('numbers rooms of the same type and keeps custom names', () => {
    const base = makeVersionView();
    const [living] = base.rooms;
    if (!living) {
      throw new Error('room expected');
    }
    const livingConfig = base.configuration.rooms[0];
    if (!livingConfig) {
      throw new Error('room expected');
    }
    const version = makeVersionView({
      rooms: [
        living,
        { ...living, clientId: 'second' },
        { ...living, clientId: 'third' },
      ],
      configuration: {
        ...base.configuration,
        rooms: [{ ...livingConfig, clientId: 'third', name: 'Hall' }],
      },
    });

    expect(snapshotRooms(version).map((room) => room.name)).toEqual([
      'Living room 1',
      'Living room 2',
      'Hall',
    ]);
  });

  it('never marks a category as disabled', () => {
    const model = toSnapshotModel(makeVersionView());
    const lines = [
      ...model.materials.rooms.flatMap((room) => room.lines),
      ...model.engineering.lines,
    ];

    expect(lines.some((line) => line.disabled)).toBe(false);
  });

  it('marks lines that are no longer available and keeps their amount', () => {
    const lineId = `MATERIALS:${calculationIds.livingRoom}:cat-floor`;
    const version = makeVersionView();
    const priceStatus = version.priceStatus;
    if (!priceStatus) {
      throw new Error('price status expected');
    }
    const model = toSnapshotModel({
      ...version,
      priceStatus: {
        ...priceStatus,
        unavailableItems: [{ lineId, productId: null, optionId: null }],
      },
    });
    const marked = model.materials.rooms
      .flatMap((room) => room.lines)
      .filter((line) => line.errorCode === 'PRODUCT_UNAVAILABLE');

    expect(marked.map((line) => line.id)).toEqual([lineId]);
    expect(marked[0]?.amountCents).toBe(42000);
  });
});

describe('parseVersionNumber', () => {
  it.each(['1', '2', '40'])('accepts %s', (raw) => {
    expect(parseVersionNumber(raw)).toBe(Number(raw));
  });

  it.each([
    'abc',
    '0',
    '1.5',
    '-1',
    '',
    '01',
    ' 1',
    '1e3',
    '99999999999999999999',
  ])('rejects %j', (raw) => {
    expect(parseVersionNumber(raw)).toBeNull();
  });
});

describe('isPublicId', () => {
  it('accepts up to 64 characters', () => {
    expect(isPublicId('a'.repeat(64))).toBe(true);
    expect(isPublicId('a'.repeat(65))).toBe(false);
    expect(isPublicId('')).toBe(false);
  });
});

describe('snapshotRoomViews', () => {
  it('takes the layouts and room names of the snapshot', () => {
    const version = makeElementsVersionView();
    const views = snapshotRoomViews(version);

    expect(views.map((view) => view.name)).toEqual([
      'Living room 1',
      'Bathroom 1',
    ]);
    expect(views.map((view) => view.room.clientId)).toEqual([
      calculationIds.livingRoom,
      calculationIds.bathroom,
    ]);
    expect(views[0]?.layout).toBe(version.elements?.rooms[0]?.layout);
  });

  it('returns what the snapshot holds, not what the catalog would compute', () => {
    const version = makeElementsVersionView();
    const opening = version.elements?.rooms[0]?.layout.openings[0];
    if (!opening) throw new Error('opening expected');
    opening.widthMm = 930;

    expect(snapshotRoomViews(version)[0]?.layout.openings[0]?.widthMm).toBe(
      930,
    );
  });

  it('keeps the saved places and sizes of the openings', () => {
    const [living] = snapshotRoomViews(makePlacedVersionView());

    expect(living?.layout).toEqual(makePinnedRoomLayout());
    expect(living?.room.elements).toEqual(pinnedRoomLayoutInput.elements);
  });

  it('shows the saved layout even when the elements would give another one', () => {
    const version = makePlacedVersionView();
    const window = version.elements?.rooms[0]?.layout.openings[1];
    if (!window) throw new Error('opening expected');
    Object.assign(window, { wall: 'B', offsetMm: 2000, widthMm: 1100 });

    expect(snapshotRoomViews(version)[0]?.layout.openings[1]).toMatchObject({
      wall: 'B',
      offsetMm: 2000,
      widthMm: 1100,
    });
  });

  it('leaves a snapshot saved without a swing as it was', () => {
    const version = makeElementsVersionView();
    for (const { layout } of version.elements?.rooms ?? []) {
      for (const opening of layout.openings) delete opening.swing;
    }
    const saved = structuredClone(version.elements?.rooms);
    const views = snapshotRoomViews(version);

    expect(views.map((view) => view.layout)).toStrictEqual(
      saved?.map(({ layout }) => layout),
    );
    expect(views.map((view) => view.room.elements)).toEqual([null, null]);
  });

  it('takes the surface of every category from the saved cuts', () => {
    const [view] = snapshotRoomViews(makeElementsVersionView());

    expect(view?.surfaces.categories).toContainEqual({
      id: categoryIds.floor,
      surface: 'FLOOR',
    });
    expect(view?.surfaces.names.get(productIds.laminate)).toBe(
      'Oak Natural Laminate',
    );
    expect(
      snapshotRoomViews(makeElementsVersionView({ cuts: undefined }))[0]
        ?.surfaces.categories,
    ).toEqual([]);
  });

  it('leaves out rooms without a layout', () => {
    const version = makeElementsVersionView();
    version.elements?.rooms.splice(0, 1);

    expect(snapshotRoomViews(version).map((view) => view.name)).toEqual([
      'Bathroom 1',
    ]);
  });

  it('returns nothing for a snapshot without elements', () => {
    expect(snapshotRoomViews(makeVersionView())).toEqual([]);
  });
});

describe('snapshotProductNames', () => {
  it('maps products to the names saved in the lines', () => {
    const names = snapshotProductNames(makeVersionView().lines);

    expect(names.get(productIds.laminate)).toBe('Oak Natural Laminate');
    expect(names.size).toBe(4);
  });
});
