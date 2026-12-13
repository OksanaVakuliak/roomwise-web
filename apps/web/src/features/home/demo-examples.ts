import type { PlanLayout, PlanRoom } from './HomePlan/plan-layout';

export const EXAMPLE_IDS = ['studio', 'twoRoom', 'bathroom'] as const;

export type ExampleId = (typeof EXAMPLE_IDS)[number];

export type ExampleRoomId =
  | 'kitchenLiving'
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'hall'
  | 'bath';

export type DemoExample = {
  id: ExampleId;
  publicId: string;
  areaM2: number;
  roomCount: number;
  usdCents: number;
  uahKopecks: number;
  labeledRooms: readonly ExampleRoomId[];
  layout: PlanLayout;
};

const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 240;
const THUMB_DETAIL = 0.7;
const THUMB_SCALE = 28;
const BATHROOM_SCALE = 56;

function thumbView(width: number, height: number, scale: number) {
  return {
    scale,
    originX: 24 + (296 - width * scale) / 2,
    originY: 34 + (196 - height * scale) / 2,
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    detail: THUMB_DETAIL,
  };
}

function room(
  id: string,
  [x, y, w, h]: readonly [number, number, number, number],
  floor: PlanRoom['floor'],
  plateWidth: number,
  labelX?: number,
  labelY?: number,
): PlanRoom {
  return { id, x, y, w, h, floor, plateWidth, labelX, labelY };
}

const STUDIO: PlanLayout = {
  width: 8,
  height: 4,
  view: thumbView(8, 4, THUMB_SCALE),
  rooms: [
    room('kitchenLiving', [0, 0, 8, 4], 'wood', 82, 2.9, 2),
    room('bath', [6, 2, 2, 2], 'tile', 52),
  ],
  walls: [
    [6, 2, 6, 4],
    [6, 2, 8, 2],
  ],
  openings: [
    { kind: 'window', axis: 'h', at: 0, from: 1, width: 1.6 },
    { kind: 'window', axis: 'h', at: 0, from: 3.4, width: 1.6 },
    { kind: 'window', axis: 'h', at: 0, from: 5.8, width: 1.6 },
    {
      kind: 'door',
      axis: 'h',
      at: 4,
      from: 4.4,
      width: 0.8,
      hinge: 'a',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'v',
      at: 6,
      from: 2.6,
      width: 0.8,
      hinge: 'a',
      swing: 1,
    },
  ],
};

const TWO_ROOM: PlanLayout = {
  width: 8.6,
  height: 6.75,
  view: thumbView(8.6, 6.75, THUMB_SCALE),
  rooms: [
    room('living', [0, 0, 4.6, 4], 'wood', 67),
    room('bedroom', [4.6, 0, 4, 4], 'wood', 47),
    room('kitchen', [0, 4, 3.4, 2.75], 'tile', 47),
    room('hall', [3.4, 4, 2.4, 2.75], 'paint', 62),
    room('bath', [5.8, 4, 2.8, 2.75], 'tile', 52),
  ],
  walls: [
    [0, 4, 8.6, 4],
    [4.6, 0, 4.6, 4],
    [3.4, 4, 3.4, 6.75],
    [5.8, 4, 5.8, 6.75],
  ],
  openings: [
    { kind: 'window', axis: 'h', at: 0, from: 1, width: 2.4 },
    { kind: 'window', axis: 'h', at: 0, from: 5.8, width: 2 },
    { kind: 'window', axis: 'v', at: 0, from: 4.5, width: 1.5 },
    {
      kind: 'door',
      axis: 'h',
      at: 6.75,
      from: 4.2,
      width: 0.8,
      hinge: 'a',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'h',
      at: 4,
      from: 3.5,
      width: 0.8,
      hinge: 'a',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'h',
      at: 4,
      from: 4.9,
      width: 0.8,
      hinge: 'b',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'v',
      at: 3.4,
      from: 4.6,
      width: 0.8,
      hinge: 'b',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'v',
      at: 5.8,
      from: 4.6,
      width: 0.8,
      hinge: 'a',
      swing: 1,
    },
  ],
};

const BATHROOM: PlanLayout = {
  width: 2.5,
  height: 1.8,
  view: thumbView(2.5, 1.8, BATHROOM_SCALE),
  rooms: [room('bath', [0, 0, 2.5, 1.8], 'tile', 0)],
  walls: [],
  openings: [
    {
      kind: 'door',
      axis: 'v',
      at: 2.5,
      from: 0.95,
      width: 0.7,
      hinge: 'a',
      swing: -1,
    },
  ],
};

export const DEMO_EXAMPLES: readonly DemoExample[] = [
  {
    id: 'studio',
    publicId: '1gwrJXllmlHIrxkJfGFS9A',
    areaM2: 32,
    roomCount: 2,
    usdCents: 838734,
    uahKopecks: 37956319,
    labeledRooms: ['kitchenLiving', 'bath'],
    layout: STUDIO,
  },
  {
    id: 'twoRoom',
    publicId: 'Af7023do5zGlsm-Shb0rhw',
    areaM2: 58,
    roomCount: 5,
    usdCents: 1590270,
    uahKopecks: 71966554,
    labeledRooms: ['living', 'bedroom', 'kitchen', 'hall', 'bath'],
    layout: TWO_ROOM,
  },
  {
    id: 'bathroom',
    publicId: '-Lpq5gB_zLS_SD-DBcOIqQ',
    areaM2: 4.5,
    roomCount: 1,
    usdCents: 230835,
    uahKopecks: 10446278,
    labeledRooms: [],
    layout: BATHROOM,
  },
];
