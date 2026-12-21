import { describe, expect, it } from 'vitest';
import { makeDraftRoom } from '@/test/fixtures/draft';
import {
  type DraftElement,
  DraftElementSchema,
  DraftRoomSchema,
} from './schema';

const element = (index: number): DraftElement => ({
  clientId: `element-${index}`,
  typeId: '00000000-0000-4000-8000-000000000901',
  origin: 'DEFAULT',
});

const elements = (count: number) =>
  Array.from({ length: count }, (_, index) => element(index));

const parses = (value: unknown) =>
  DraftRoomSchema.safeParse({ ...makeDraftRoom(), elements: value }).success;

describe('DraftElementSchema', () => {
  it('accepts an element with and without a placement', () => {
    const placed: DraftElement = {
      ...element(1),
      origin: 'ADDED',
      placement: { wall: 'B', offsetMm: 100, bottomMm: 0 },
    };

    expect(DraftElementSchema.parse(element(0))).toEqual(element(0));
    expect(DraftElementSchema.parse(placed)).toEqual(placed);
  });
});

describe('DraftRoomSchema elements', () => {
  it('accepts null, an empty array and up to 40 elements', () => {
    expect(parses(null)).toBe(true);
    expect(parses([])).toBe(true);
    expect(parses(elements(40))).toBe(true);
  });

  it('rejects more than 40 elements and duplicate client ids', () => {
    expect(parses(elements(41))).toBe(false);
    expect(parses([element(1), element(1)])).toBe(false);
  });

  it('requires the key', () => {
    const { elements: _, ...room } = makeDraftRoom();

    expect(DraftRoomSchema.safeParse(room).success).toBe(false);
  });
});
