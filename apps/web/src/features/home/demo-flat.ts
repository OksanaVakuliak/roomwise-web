import type { FloorMaterial } from './FloorPattern/floor-materials';
import type { PlanLayout } from './HomePlan/plan-layout';

export const FALLBACK_UAH_PER_USD = 41.5;

export const cents = (uahPerSquareMeter: number) =>
  Math.round((uahPerSquareMeter / FALLBACK_UAH_PER_USD) * 100);

export const ROOM_IDS = [
  'living',
  'bedroom',
  'kitchen',
  'hall',
  'bath',
] as const;

export type DemoRoomId = (typeof ROOM_IDS)[number];

export const FLOOR_PRICE_CENTS: Record<FloorMaterial, number> = {
  oak: cents(640),
  walnut: cents(780),
  ash: cents(980),
  pine: cents(520),
};

type RoomRates = {
  width: number;
  height: number;
  baseCents: number;
  materialsCents: number;
  engineeringCents: number;
  chosenFloor: boolean;
};

const ROOM_RATES: Record<DemoRoomId, RoomRates> = {
  living: {
    width: 5.4,
    height: 4.2,
    baseCents: cents(1250),
    materialsCents: cents(700),
    engineeringCents: cents(480),
    chosenFloor: true,
  },
  bedroom: {
    width: 4.2,
    height: 4.2,
    baseCents: cents(1250),
    materialsCents: cents(700),
    engineeringCents: cents(420),
    chosenFloor: true,
  },
  kitchen: {
    width: 3.6,
    height: 3,
    baseCents: cents(1500),
    materialsCents: cents(1600),
    engineeringCents: cents(900),
    chosenFloor: false,
  },
  hall: {
    width: 2.8,
    height: 3,
    baseCents: cents(1100),
    materialsCents: cents(600),
    engineeringCents: cents(350),
    chosenFloor: false,
  },
  bath: {
    width: 3.2,
    height: 3,
    baseCents: cents(2600),
    materialsCents: cents(2100),
    engineeringCents: cents(1700),
    chosenFloor: false,
  },
};

export const DEMO_FLAT_WIDTH = 9.6;
export const DEMO_FLAT_HEIGHT = 7.2;

export const DEMO_FLAT_PLAN: PlanLayout = {
  width: DEMO_FLAT_WIDTH,
  height: DEMO_FLAT_HEIGHT,
  view: { scale: 40, originX: 44, originY: 40, width: 440, height: 340 },
  rooms: [
    {
      id: 'living',
      x: 0,
      y: 0,
      w: 5.4,
      h: 4.2,
      floor: 'wood',
      plateWidth: 100,
    },
    {
      id: 'bedroom',
      x: 5.4,
      y: 0,
      w: 4.2,
      h: 4.2,
      floor: 'wood',
      plateWidth: 96,
    },
    {
      id: 'kitchen',
      x: 0,
      y: 4.2,
      w: 3.6,
      h: 3,
      floor: 'tile',
      plateWidth: 80,
    },
    {
      id: 'hall',
      x: 3.6,
      y: 4.2,
      w: 2.8,
      h: 3,
      floor: 'paint',
      plateWidth: 96,
    },
    {
      id: 'bath',
      x: 6.4,
      y: 4.2,
      w: 3.2,
      h: 3,
      floor: 'tile',
      plateWidth: 84,
      labelX: 8.3,
    },
  ],
  walls: [
    [0, 4.2, 9.6, 4.2],
    [5.4, 0, 5.4, 4.2],
    [3.6, 4.2, 3.6, 7.2],
    [6.4, 4.2, 6.4, 7.2],
  ],
  openings: [
    { kind: 'window', axis: 'h', at: 0, from: 1.4, width: 2.5 },
    { kind: 'window', axis: 'h', at: 0, from: 6.55, width: 1.9 },
    { kind: 'window', axis: 'v', at: 0, from: 4.95, width: 1.5 },
    {
      kind: 'door',
      axis: 'h',
      at: 7.2,
      from: 4.4,
      width: 0.8,
      hinge: 'a',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'v',
      at: 3.6,
      from: 5.4,
      width: 0.8,
      hinge: 'b',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'v',
      at: 6.4,
      from: 5.4,
      width: 0.8,
      hinge: 'a',
      swing: 1,
    },
    {
      kind: 'door',
      axis: 'h',
      at: 4.2,
      from: 3.9,
      width: 0.8,
      hinge: 'a',
      swing: -1,
    },
    {
      kind: 'door',
      axis: 'h',
      at: 4.2,
      from: 5.5,
      width: 0.8,
      hinge: 'b',
      swing: -1,
    },
  ],
};

export type CostParts = {
  base: number;
  materials: number;
  engineering: number;
  additional: number;
  total: number;
};

export function roomArea(id: DemoRoomId): number {
  const { width, height } = ROOM_RATES[id];
  return width * height;
}

export function roomSize(id: DemoRoomId): { width: number; height: number } {
  const { width, height } = ROOM_RATES[id];
  return { width, height };
}

export function flatArea(): number {
  return ROOM_IDS.reduce((sum, id) => sum + roomArea(id), 0);
}

function combine(
  base: number,
  materials: number,
  engineering: number,
): CostParts {
  return {
    base,
    materials,
    engineering,
    additional: 0,
    total: base + materials + engineering,
  };
}

export function roomCost(id: DemoRoomId, floor: FloorMaterial): CostParts {
  const rates = ROOM_RATES[id];
  const area = roomArea(id);
  const floorCents = rates.chosenFloor ? FLOOR_PRICE_CENTS[floor] : 0;
  return combine(
    Math.round(area * rates.baseCents),
    Math.round(area * (rates.materialsCents + floorCents)),
    Math.round(area * rates.engineeringCents),
  );
}

export function flatCost(floor: FloorMaterial): CostParts {
  const rooms = ROOM_IDS.map((id) => roomCost(id, floor));
  return combine(
    rooms.reduce((sum, part) => sum + part.base, 0),
    rooms.reduce((sum, part) => sum + part.materials, 0),
    rooms.reduce((sum, part) => sum + part.engineering, 0),
  );
}
