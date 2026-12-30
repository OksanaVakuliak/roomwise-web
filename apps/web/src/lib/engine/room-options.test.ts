import { describe, expect, it } from 'vitest';
import {
  HEATED_FLOOR_CODE,
  isOptionAllowedForRoom,
  roomOptionsFor,
  withAvailability,
} from './room-options';

const base = {
  code: null,
  kind: 'ENGINEERING',
  perRoom: true,
  unit: 'ROOM',
  roomTypeCodes: [] as string[],
  scopes: ['FULL', 'PARTIAL'] as ('FULL' | 'PARTIAL')[],
};

describe('isOptionAllowedForRoom', () => {
  it('allows an option without room type restriction', () => {
    expect(isOptionAllowedForRoom({ roomTypeCodes: [] }, 'BEDROOM')).toBe(true);
  });

  it('allows only listed room types', () => {
    const option = { roomTypeCodes: ['BATHROOM'] };
    expect(isOptionAllowedForRoom(option, 'BATHROOM')).toBe(true);
    expect(isOptionAllowedForRoom(option, 'BEDROOM')).toBe(false);
  });

  it('rejects an unavailable option', () => {
    expect(
      isOptionAllowedForRoom(
        { roomTypeCodes: [], available: false },
        'BEDROOM',
      ),
    ).toBe(false);
  });
});

describe('roomOptionsFor', () => {
  const options = [
    { ...base, id: 'a' },
    { ...base, id: 'b', roomTypeCodes: ['BATHROOM'] },
    { ...base, id: 'c', kind: 'ADDITIONAL' },
    { ...base, id: 'd', perRoom: false },
    { ...base, id: 'e', code: HEATED_FLOOR_CODE },
    { ...base, id: 'f', available: false },
  ];

  it('keeps allowed per-room engineering options without heated floor', () => {
    expect(
      roomOptionsFor(options, 'BEDROOM', 'FULL', {}).map((o) => o.id),
    ).toEqual(['a']);
    expect(
      roomOptionsFor(options, 'BATHROOM', 'FULL', {}).map((o) => o.id),
    ).toEqual(['a', 'b']);
  });

  it('offers piece engineering options in every allowed room', () => {
    const pieces = [
      { ...base, id: 'p', perRoom: false, unit: 'PIECE' },
      { ...base, id: 'q', perRoom: false, unit: 'PROJECT' },
      { ...base, id: 'r', perRoom: false, unit: 'PIECE', kind: 'ADDITIONAL' },
    ];
    expect(
      roomOptionsFor(pieces, 'BEDROOM', 'FULL', {}).map((o) => o.id),
    ).toEqual(['p']);
  });

  it('hides options that pricing no longer offers', () => {
    const pieces = ['p', 'q', 'r'].map((id) => ({
      ...base,
      id,
      perRoom: false,
      unit: 'PIECE',
    }));
    const offered = withAvailability(pieces, [
      { id: 'p', available: true },
      { id: 'q', available: false },
    ]);

    expect(
      roomOptionsFor(offered, 'BEDROOM', 'FULL', { q: {} }).map((o) => o.id),
    ).toEqual(['p']);
  });

  it('returns nothing without a room type', () => {
    expect(roomOptionsFor(options, null, 'FULL', {})).toEqual([]);
  });

  it('hides options outside the scope unless chosen', () => {
    const scoped = [
      { ...base, id: 'a', scopes: ['FULL' as const] },
      { ...base, id: 'b', scopes: ['FULL' as const] },
      { ...base, id: 'c' },
    ];
    expect(
      roomOptionsFor(scoped, 'BEDROOM', 'PARTIAL', { b: {} }).map((o) => o.id),
    ).toEqual(['b', 'c']);
    expect(
      roomOptionsFor(scoped, 'BEDROOM', 'FULL', {}).map((o) => o.id),
    ).toEqual(['a', 'b', 'c']);
  });
});
