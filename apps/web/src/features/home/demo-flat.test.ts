import { describe, expect, it } from 'vitest';
import {
  DEMO_FLAT_PLAN,
  FALLBACK_UAH_PER_USD,
  FLOOR_PRICE_CENTS,
  flatArea,
  flatCost,
  ROOM_IDS,
  roomArea,
  roomCost,
} from './demo-flat';
import { FLOOR_MATERIALS } from './FloorPattern/floor-materials';

const toUah = (cents: number) =>
  Math.round((cents / 100) * FALLBACK_UAH_PER_USD);

describe('demo flat', () => {
  it('adds up to 69.12 square meters', () => {
    expect(flatArea()).toBeCloseTo(69.12, 6);
  });

  it('keeps every room inside the plan', () => {
    for (const room of DEMO_FLAT_PLAN.rooms) {
      expect(room.x + room.w).toBeLessThanOrEqual(DEMO_FLAT_PLAN.width + 1e-9);
      expect(room.y + room.h).toBeLessThanOrEqual(DEMO_FLAT_PLAN.height + 1e-9);
      expect(room.w * room.h).toBeCloseTo(
        roomArea(room.id as (typeof ROOM_IDS)[number]),
        6,
      );
    }
  });

  it('sums the room parts into the total', () => {
    for (const material of FLOOR_MATERIALS) {
      for (const id of ROOM_IDS) {
        const cost = roomCost(id, material);
        expect(cost.total).toBe(
          cost.base + cost.materials + cost.engineering + cost.additional,
        );
      }
    }
  });

  it('sums the flat out of its rooms', () => {
    const rooms = ROOM_IDS.map((id) => roomCost(id, 'oak'));
    expect(flatCost('oak').total).toBe(
      rooms.reduce((sum, room) => sum + room.total, 0),
    );
  });

  it('reproduces the mockup totals in hryvnias', () => {
    const living = 22.68 * (1250 + 480 + 700 + 640);
    const flat =
      22.68 * 3070 +
      17.64 * (1250 + 420 + 700 + 640) +
      10.8 * (1500 + 900 + 1600) +
      8.4 * (1100 + 350 + 600) +
      9.6 * (2600 + 1700 + 2100);
    expect(
      Math.abs(toUah(roomCost('living', 'oak').total) - living),
    ).toBeLessThanOrEqual(5);
    expect(Math.abs(toUah(flatCost('oak').total) - flat)).toBeLessThanOrEqual(
      20,
    );
  });

  it('charges the chosen floor only in the living room and bedroom', () => {
    const delta = FLOOR_PRICE_CENTS.walnut - FLOOR_PRICE_CENTS.oak;
    const living =
      roomCost('living', 'walnut').materials -
      roomCost('living', 'oak').materials;
    expect(Math.abs(living - roomArea('living') * delta)).toBeLessThanOrEqual(
      1,
    );
    expect(roomCost('kitchen', 'walnut')).toEqual(roomCost('kitchen', 'pine'));
    expect(roomCost('bath', 'ash')).toEqual(roomCost('bath', 'oak'));
  });

  it('orders the floors by price', () => {
    expect(FLOOR_PRICE_CENTS.pine).toBeLessThan(FLOOR_PRICE_CENTS.oak);
    expect(FLOOR_PRICE_CENTS.oak).toBeLessThan(FLOOR_PRICE_CENTS.walnut);
    expect(FLOOR_PRICE_CENTS.walnut).toBeLessThan(FLOOR_PRICE_CENTS.ash);
  });
});
