import { describe, expect, it } from 'vitest';
import {
  makeBathroomLayout,
  makeBedroomLayout,
} from '@/test/fixtures/elements';
import { layoutFinishes } from './finishes';

describe('layoutFinishes', () => {
  it('lists every kind of finish in a fixed order', () => {
    expect(layoutFinishes(makeBedroomLayout())).toBe(
      'SKIRTING_FLOOR SKIRTING_CEILING CASING WINDOW_SILL',
    );
  });

  it('lists only what the layout holds', () => {
    expect(layoutFinishes(makeBathroomLayout())).toBe('CASING');
  });

  it('skips a skirting without runs', () => {
    const layout = makeBedroomLayout();
    const { floor, ceiling } = layout.skirting;
    if (!floor) throw new Error('no floor skirting');

    expect(
      layoutFinishes({
        ...layout,
        openings: [],
        skirting: { floor: { ...floor, runs: [] }, ceiling },
      }),
    ).toBe('SKIRTING_CEILING');
  });

  it.each([null, undefined])('is empty without a layout (%s)', (layout) => {
    expect(layoutFinishes(layout)).toBe('');
  });
});
