import type {
  ElementCatalog,
  ElementKind,
  RoomElement,
  RoomLayout,
  RoomTypeCode,
} from '@roomwise/calc-engine';

export const elementTypeIds = {
  DOOR_INTERIOR: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1001',
  DOOR_ENTRANCE: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1002',
  DOOR_SLIDING: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1003',
  WINDOW: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1004',
  BALCONY_BLOCK: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1005',
  ARCH: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1006',
  SKIRTING_FLOOR: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1007',
  SKIRTING_CEILING: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1008',
  CASING: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d1009',
  WINDOW_SILL: 'c1a40a10-3f6b-4d0e-9a51-7e2b0c4d100a',
} as const satisfies Record<ElementKind, string>;

const elementTypes: ElementCatalog['types'] = [
  {
    id: elementTypeIds.DOOR_INTERIOR,
    kind: 'DOOR_INTERIOR',
    name: { uk: 'Міжкімнатні двері', en: 'Interior door' },
    widthMm: { min: 600, default: 800, max: 1000 },
    heightMm: { min: 1900, default: 2000, max: 2200 },
    depthMm: 40,
    bottomMm: 0,
    constraints: { minCornerOffsetMm: 100, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.DOOR_ENTRANCE,
    kind: 'DOOR_ENTRANCE',
    name: { uk: 'Вхідні двері', en: 'Entrance door' },
    widthMm: { min: 800, default: 900, max: 1100 },
    heightMm: { min: 1950, default: 2050, max: 2200 },
    depthMm: 70,
    bottomMm: 0,
    constraints: { minCornerOffsetMm: 100, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.DOOR_SLIDING,
    kind: 'DOOR_SLIDING',
    name: { uk: 'Розсувні двері', en: 'Sliding door' },
    widthMm: { min: 600, default: 800, max: 1200 },
    heightMm: { min: 1900, default: 2000, max: 2200 },
    depthMm: 40,
    bottomMm: 0,
    constraints: { minCornerOffsetMm: 100, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.WINDOW,
    kind: 'WINDOW',
    name: { uk: 'Вікно', en: 'Window' },
    widthMm: { min: 600, default: 1400, max: 2400 },
    heightMm: { min: 900, default: 1500, max: 1800 },
    depthMm: 70,
    bottomMm: 850,
    constraints: { minCornerOffsetMm: 300, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.BALCONY_BLOCK,
    kind: 'BALCONY_BLOCK',
    name: { uk: 'Балконний блок', en: 'Balcony door block' },
    widthMm: { min: 1300, default: 1500, max: 2200 },
    heightMm: { min: 2000, default: 2100, max: 2200 },
    depthMm: 70,
    bottomMm: 0,
    constraints: { minCornerOffsetMm: 300, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.ARCH,
    kind: 'ARCH',
    name: { uk: 'Арка', en: 'Archway' },
    widthMm: { min: 700, default: 1000, max: 1600 },
    heightMm: { min: 2000, default: 2100, max: 2300 },
    depthMm: 0,
    bottomMm: 0,
    constraints: { minCornerOffsetMm: 300, minGapMm: 300, minTopGapMm: 100 },
  },
  {
    id: elementTypeIds.SKIRTING_FLOOR,
    kind: 'SKIRTING_FLOOR',
    name: { uk: 'Плінтус підлоговий', en: 'Floor skirting' },
    widthMm: { min: 40, default: 60, max: 120 },
    heightMm: { min: 40, default: 60, max: 120 },
    depthMm: 15,
    bottomMm: 0,
    constraints: null,
  },
  {
    id: elementTypeIds.SKIRTING_CEILING,
    kind: 'SKIRTING_CEILING',
    name: { uk: 'Плінтус стельовий', en: 'Ceiling skirting' },
    widthMm: { min: 30, default: 50, max: 120 },
    heightMm: { min: 30, default: 50, max: 120 },
    depthMm: 30,
    bottomMm: 0,
    constraints: null,
  },
  {
    id: elementTypeIds.CASING,
    kind: 'CASING',
    name: { uk: 'Наличник', en: 'Casing' },
    widthMm: { min: 50, default: 70, max: 100 },
    heightMm: { min: 50, default: 70, max: 100 },
    depthMm: 10,
    bottomMm: 0,
    constraints: null,
  },
  {
    id: elementTypeIds.WINDOW_SILL,
    kind: 'WINDOW_SILL',
    name: { uk: 'Підвіконня', en: 'Window sill' },
    widthMm: { min: 100, default: 1000, max: 3000 },
    heightMm: { min: 20, default: 30, max: 50 },
    depthMm: 250,
    bottomMm: 0,
    constraints: null,
  },
];

const setItem = (kind: ElementKind) => ({
  elementTypeId: elementTypeIds[kind],
  quantity: 1,
});

const livingKinds: ElementKind[] = [
  'DOOR_INTERIOR',
  'WINDOW',
  'SKIRTING_FLOOR',
  'SKIRTING_CEILING',
  'CASING',
  'WINDOW_SILL',
];

const defaultKinds: Record<RoomTypeCode, ElementKind[]> = {
  LIVING_ROOM: livingKinds,
  BEDROOM: livingKinds,
  KITCHEN: livingKinds,
  KITCHEN_LIVING: livingKinds,
  BATHROOM: ['DOOR_INTERIOR', 'CASING'],
  HALLWAY: ['DOOR_INTERIOR', 'SKIRTING_FLOOR', 'SKIRTING_CEILING', 'CASING'],
  STORAGE: ['DOOR_INTERIOR', 'CASING'],
};

export function makeElementCatalog(
  overrides: Partial<ElementCatalog> = {},
): ElementCatalog {
  return {
    version: 'e1e2e3e4e5e6e7e8',
    settings: { wallThicknessMm: 120 },
    types: structuredClone(elementTypes),
    defaultSets: (Object.keys(defaultKinds) as RoomTypeCode[]).map(
      (roomTypeCode) => ({
        roomTypeCode,
        items: defaultKinds[roomTypeCode].map(setItem),
      }),
    ),
    ...overrides,
  };
}

export type ElementLayoutInput = {
  roomTypeCode: RoomTypeCode;
  room: { lengthM: number; widthM: number; heightM: number };
  elements: RoomElement[];
};

const defaultElement = (kind: ElementKind): RoomElement => ({
  clientId: `default:${kind}:1`,
  typeId: elementTypeIds[kind],
  origin: 'DEFAULT',
});

const addedElement = (kind: ElementKind): RoomElement => ({
  clientId: `added:${kind}:1`,
  typeId: elementTypeIds[kind],
  origin: 'ADDED',
});

export const bedroomLayoutInput: ElementLayoutInput = {
  roomTypeCode: 'BEDROOM',
  room: { lengthM: 4, widthM: 3.5, heightM: 2.7 },
  elements: livingKinds.map(defaultElement),
};

export const bathroomLayoutInput: ElementLayoutInput = {
  roomTypeCode: 'BATHROOM',
  room: { lengthM: 2, widthM: 2, heightM: 2.5 },
  elements: defaultKinds.BATHROOM.map(defaultElement),
};

export const livingRoomLayoutInput: ElementLayoutInput = {
  roomTypeCode: 'LIVING_ROOM',
  room: { lengthM: 5, widthM: 4, heightM: 2.7 },
  elements: [
    ...livingKinds.map(defaultElement),
    addedElement('ARCH'),
    addedElement('BALCONY_BLOCK'),
  ],
};

export const tightRoomLayoutInput: ElementLayoutInput = {
  roomTypeCode: 'BEDROOM',
  room: { lengthM: 1.2, widthM: 1.2, heightM: 2.2 },
  elements: [...livingKinds.map(defaultElement), addedElement('BALCONY_BLOCK')],
};

export const pinnedRoomLayoutInput: ElementLayoutInput = {
  roomTypeCode: 'LIVING_ROOM',
  room: { lengthM: 5, widthM: 4, heightM: 2.7 },
  elements: [
    {
      ...defaultElement('DOOR_INTERIOR'),
      placement: { wall: 'D', offsetMm: 600, bottomMm: 0 },
      size: { widthMm: 900, heightMm: 2100 },
      swing: { side: 'RIGHT', opens: 'OUT' },
    },
    {
      ...defaultElement('WINDOW'),
      placement: { wall: 'C', offsetMm: 1200, bottomMm: 900 },
      size: { widthMm: 1200, heightMm: 1400 },
    },
    defaultElement('SKIRTING_FLOOR'),
    defaultElement('SKIRTING_CEILING'),
    defaultElement('CASING'),
    defaultElement('WINDOW_SILL'),
    {
      ...addedElement('BALCONY_BLOCK'),
      placement: { wall: 'C', offsetMm: 2700, bottomMm: 0 },
      size: { widthMm: 1800, heightMm: 2100 },
      swing: { side: 'RIGHT', opens: 'IN' },
    },
  ],
};

export function makeBedroomLayout(): RoomLayout {
  return {
    wallThicknessMm: 120,
    walls: {
      A: { lengthMm: 3500 },
      B: { lengthMm: 4000 },
      C: { lengthMm: 3500 },
      D: { lengthMm: 4000 },
    },
    openings: [
      {
        clientId: 'default:DOOR_INTERIOR:1',
        typeId: elementTypeIds.DOOR_INTERIOR,
        kind: 'DOOR_INTERIOR',
        wall: 'A',
        offsetMm: 100,
        bottomMm: 0,
        widthMm: 800,
        heightMm: 2000,
        depthMm: 40,
        reduced: false,
        casing: { widthMm: 70, depthMm: 10 },
        sill: null,
      },
      {
        clientId: 'default:WINDOW:1',
        typeId: elementTypeIds.WINDOW,
        kind: 'WINDOW',
        wall: 'B',
        offsetMm: 1300,
        bottomMm: 850,
        widthMm: 1400,
        heightMm: 1500,
        depthMm: 70,
        reduced: false,
        casing: null,
        sill: { depthMm: 250, thicknessMm: 30 },
      },
    ],
    skirting: {
      floor: {
        typeId: elementTypeIds.SKIRTING_FLOOR,
        heightMm: 60,
        depthMm: 15,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 100 },
          { wall: 'A', fromMm: 900, toMm: 3500 },
          { wall: 'B', fromMm: 0, toMm: 4000 },
          { wall: 'C', fromMm: 0, toMm: 3500 },
          { wall: 'D', fromMm: 0, toMm: 4000 },
        ],
      },
      ceiling: {
        typeId: elementTypeIds.SKIRTING_CEILING,
        heightMm: 50,
        depthMm: 30,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 3500 },
          { wall: 'B', fromMm: 0, toMm: 4000 },
          { wall: 'C', fromMm: 0, toMm: 3500 },
          { wall: 'D', fromMm: 0, toMm: 4000 },
        ],
      },
    },
    skipped: [],
  };
}

export function makeBathroomLayout(): RoomLayout {
  return {
    wallThicknessMm: 120,
    walls: {
      A: { lengthMm: 2000 },
      B: { lengthMm: 2000 },
      C: { lengthMm: 2000 },
      D: { lengthMm: 2000 },
    },
    openings: [
      {
        clientId: 'default:DOOR_INTERIOR:1',
        typeId: elementTypeIds.DOOR_INTERIOR,
        kind: 'DOOR_INTERIOR',
        wall: 'A',
        offsetMm: 100,
        bottomMm: 0,
        widthMm: 800,
        heightMm: 2000,
        depthMm: 40,
        reduced: false,
        casing: { widthMm: 70, depthMm: 10 },
        sill: null,
      },
    ],
    skirting: {
      floor: null,
      ceiling: null,
    },
    skipped: [],
  };
}

export function makeLivingRoomLayout(): RoomLayout {
  return {
    wallThicknessMm: 120,
    walls: {
      A: { lengthMm: 4000 },
      B: { lengthMm: 5000 },
      C: { lengthMm: 4000 },
      D: { lengthMm: 5000 },
    },
    openings: [
      {
        clientId: 'default:DOOR_INTERIOR:1',
        typeId: elementTypeIds.DOOR_INTERIOR,
        kind: 'DOOR_INTERIOR',
        wall: 'A',
        offsetMm: 100,
        bottomMm: 0,
        widthMm: 800,
        heightMm: 2000,
        depthMm: 40,
        reduced: false,
        casing: { widthMm: 70, depthMm: 10 },
        sill: null,
      },
      {
        clientId: 'default:WINDOW:1',
        typeId: elementTypeIds.WINDOW,
        kind: 'WINDOW',
        wall: 'B',
        offsetMm: 1800,
        bottomMm: 850,
        widthMm: 1400,
        heightMm: 1500,
        depthMm: 70,
        reduced: false,
        casing: null,
        sill: { depthMm: 250, thicknessMm: 30 },
      },
      {
        clientId: 'added:ARCH:1',
        typeId: elementTypeIds.ARCH,
        kind: 'ARCH',
        wall: 'A',
        offsetMm: 1200,
        bottomMm: 0,
        widthMm: 1000,
        heightMm: 2100,
        depthMm: 0,
        reduced: false,
        casing: null,
        sill: null,
      },
      {
        clientId: 'added:BALCONY_BLOCK:1',
        typeId: elementTypeIds.BALCONY_BLOCK,
        kind: 'BALCONY_BLOCK',
        wall: 'C',
        offsetMm: 300,
        bottomMm: 0,
        widthMm: 1500,
        heightMm: 2100,
        depthMm: 70,
        reduced: false,
        casing: null,
        sill: { depthMm: 250, thicknessMm: 30 },
      },
    ],
    skirting: {
      floor: {
        typeId: elementTypeIds.SKIRTING_FLOOR,
        heightMm: 60,
        depthMm: 15,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 100 },
          { wall: 'A', fromMm: 900, toMm: 1200 },
          { wall: 'A', fromMm: 2200, toMm: 4000 },
          { wall: 'B', fromMm: 0, toMm: 5000 },
          { wall: 'C', fromMm: 0, toMm: 300 },
          { wall: 'C', fromMm: 1800, toMm: 4000 },
          { wall: 'D', fromMm: 0, toMm: 5000 },
        ],
      },
      ceiling: {
        typeId: elementTypeIds.SKIRTING_CEILING,
        heightMm: 50,
        depthMm: 30,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 4000 },
          { wall: 'B', fromMm: 0, toMm: 5000 },
          { wall: 'C', fromMm: 0, toMm: 4000 },
          { wall: 'D', fromMm: 0, toMm: 5000 },
        ],
      },
    },
    skipped: [],
  };
}

export function makeTightRoomLayout(): RoomLayout {
  return {
    wallThicknessMm: 120,
    walls: {
      A: { lengthMm: 1200 },
      B: { lengthMm: 1200 },
      C: { lengthMm: 1200 },
      D: { lengthMm: 1200 },
    },
    openings: [
      {
        clientId: 'default:DOOR_INTERIOR:1',
        typeId: elementTypeIds.DOOR_INTERIOR,
        kind: 'DOOR_INTERIOR',
        wall: 'A',
        offsetMm: 100,
        bottomMm: 0,
        widthMm: 800,
        heightMm: 2000,
        depthMm: 40,
        reduced: false,
        casing: { widthMm: 70, depthMm: 10 },
        sill: null,
      },
      {
        clientId: 'default:WINDOW:1',
        typeId: elementTypeIds.WINDOW,
        kind: 'WINDOW',
        wall: 'B',
        offsetMm: 300,
        bottomMm: 850,
        widthMm: 600,
        heightMm: 900,
        depthMm: 70,
        reduced: true,
        casing: null,
        sill: { depthMm: 250, thicknessMm: 30 },
      },
    ],
    skirting: {
      floor: {
        typeId: elementTypeIds.SKIRTING_FLOOR,
        heightMm: 60,
        depthMm: 15,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 100 },
          { wall: 'A', fromMm: 900, toMm: 1200 },
          { wall: 'B', fromMm: 0, toMm: 1200 },
          { wall: 'C', fromMm: 0, toMm: 1200 },
          { wall: 'D', fromMm: 0, toMm: 1200 },
        ],
      },
      ceiling: {
        typeId: elementTypeIds.SKIRTING_CEILING,
        heightMm: 50,
        depthMm: 30,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 1200 },
          { wall: 'B', fromMm: 0, toMm: 1200 },
          { wall: 'C', fromMm: 0, toMm: 1200 },
          { wall: 'D', fromMm: 0, toMm: 1200 },
        ],
      },
    },
    skipped: [
      {
        clientId: 'added:BALCONY_BLOCK:1',
        typeId: elementTypeIds.BALCONY_BLOCK,
        kind: 'BALCONY_BLOCK',
        reason: 'NO_SPACE',
      },
    ],
  };
}

export function makePinnedRoomLayout(): RoomLayout {
  return {
    wallThicknessMm: 120,
    walls: {
      A: { lengthMm: 4000 },
      B: { lengthMm: 5000 },
      C: { lengthMm: 4000 },
      D: { lengthMm: 5000 },
    },
    openings: [
      {
        clientId: 'default:DOOR_INTERIOR:1',
        typeId: elementTypeIds.DOOR_INTERIOR,
        kind: 'DOOR_INTERIOR',
        wall: 'D',
        offsetMm: 600,
        bottomMm: 0,
        widthMm: 900,
        heightMm: 2100,
        depthMm: 40,
        reduced: false,
        casing: { widthMm: 70, depthMm: 10 },
        sill: null,
        swing: { side: 'RIGHT', opens: 'OUT' },
      },
      {
        clientId: 'default:WINDOW:1',
        typeId: elementTypeIds.WINDOW,
        kind: 'WINDOW',
        wall: 'C',
        offsetMm: 1200,
        bottomMm: 900,
        widthMm: 1200,
        heightMm: 1400,
        depthMm: 70,
        reduced: false,
        casing: null,
        sill: { depthMm: 250, thicknessMm: 30 },
        swing: null,
      },
    ],
    skirting: {
      floor: {
        typeId: elementTypeIds.SKIRTING_FLOOR,
        heightMm: 60,
        depthMm: 15,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 4000 },
          { wall: 'B', fromMm: 0, toMm: 5000 },
          { wall: 'C', fromMm: 0, toMm: 4000 },
          { wall: 'D', fromMm: 0, toMm: 600 },
          { wall: 'D', fromMm: 1500, toMm: 5000 },
        ],
      },
      ceiling: {
        typeId: elementTypeIds.SKIRTING_CEILING,
        heightMm: 50,
        depthMm: 30,
        runs: [
          { wall: 'A', fromMm: 0, toMm: 4000 },
          { wall: 'B', fromMm: 0, toMm: 5000 },
          { wall: 'C', fromMm: 0, toMm: 4000 },
          { wall: 'D', fromMm: 0, toMm: 5000 },
        ],
      },
    },
    skipped: [
      {
        clientId: 'added:BALCONY_BLOCK:1',
        typeId: elementTypeIds.BALCONY_BLOCK,
        kind: 'BALCONY_BLOCK',
        reason: 'NO_SPACE',
      },
    ],
  };
}

export function withDefaultSwing(layout: RoomLayout): RoomLayout {
  return {
    ...layout,
    openings: layout.openings.map((opening) => ({
      ...opening,
      swing:
        opening.kind === 'WINDOW' || opening.kind === 'ARCH'
          ? null
          : { side: 'LEFT', opens: 'IN' },
    })),
  };
}
