import { describe, expect, it } from 'vitest';
import { makeDraftRoom, makeEmptyDraft } from '@/test/fixtures/draft';
import { pinnedRoomLayoutInput } from '@/test/fixtures/elements';
import { DRAFT_VERSION, migrate } from './migrate';
import {
  type DraftElement,
  DraftElementSchema,
  DraftRoomSchema,
  DraftV1Schema,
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

describe('draft v4 elements', () => {
  it.each([
    ['without the new fields', elements(2)],
    ['with a placement, a size and a swing', pinnedRoomLayoutInput.elements],
  ])('loads a stored draft %s unchanged', (_, list) => {
    const draft = makeEmptyDraft({
      rooms: [makeDraftRoom({ elements: list })],
    });

    expect(DRAFT_VERSION).toBe(4);
    expect(DraftV1Schema.parse(draft)).toEqual(draft);
    expect(migrate(draft, 4)).toEqual({ draft });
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
