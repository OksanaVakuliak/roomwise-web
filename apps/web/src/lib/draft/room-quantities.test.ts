import { describe, expect, it } from 'vitest';
import { roomQuantitiesOf, withRoomQuantities } from './room-quantities';

const rooms = ['a', 'b', 'c'];

describe('roomQuantitiesOf', () => {
  it('is empty when the option is not chosen', () => {
    expect(roomQuantitiesOf(undefined, rooms)).toEqual({});
  });

  it('keeps only positive entries of allowed rooms', () => {
    const chosen = { roomQuantities: { a: 2, b: 0, gone: 4 } };

    expect(roomQuantitiesOf(chosen, rooms)).toEqual({ a: 2 });
  });

  it('splits a quantity over the chosen rooms with the remainder first', () => {
    const chosen = { quantity: 5, roomClientIds: ['c', 'a', 'gone'] };

    expect(roomQuantitiesOf(chosen, rooms)).toEqual({ a: 3, c: 2 });
  });

  it('splits over every allowed room when no chosen room is allowed', () => {
    expect(
      roomQuantitiesOf({ quantity: 2, roomClientIds: ['gone'] }, rooms),
    ).toEqual({ a: 1, b: 1 });
    expect(roomQuantitiesOf({ quantity: 7 }, rooms)).toEqual({
      a: 3,
      b: 2,
      c: 2,
    });
  });

  it('counts a chosen option without quantity as one piece', () => {
    expect(roomQuantitiesOf({}, rooms)).toEqual({ a: 1 });
  });

  it('is empty without allowed rooms', () => {
    expect(roomQuantitiesOf({ quantity: 3 }, [])).toEqual({});
  });
});

describe('withRoomQuantities', () => {
  it('keeps the total and the rooms in sync', () => {
    expect(withRoomQuantities({ a: 2, b: 0, c: 3 })).toEqual({
      quantity: 5,
      roomClientIds: ['a', 'c'],
      roomQuantities: { a: 2, c: 3 },
    });
  });

  it('adds the missing pieces to the first room', () => {
    expect(withRoomQuantities({ a: 1, c: 1 }, 4)).toEqual({
      quantity: 4,
      roomClientIds: ['a', 'c'],
      roomQuantities: { a: 3, c: 1 },
    });
  });

  it('drops the option when nothing is left', () => {
    expect(withRoomQuantities({ a: 0 }, 2)).toBeUndefined();
    expect(withRoomQuantities({ a: 0 })).toBeUndefined();
    expect(withRoomQuantities({})).toBeUndefined();
  });
});
