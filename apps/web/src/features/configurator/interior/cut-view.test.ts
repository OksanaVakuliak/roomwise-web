import type { Cuts } from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import { makeCuts } from '@/test/fixtures/cuts';
import {
  type CutViewOptions,
  layerHeight,
  MAX_LAYER_HEIGHT,
  MIN_LAYER_HEIGHT,
  toCutConstructions,
} from './cut-view';

const options: CutViewOptions = {
  locale: 'uk',
  formatPrice: (layer) => `$${layer.amountCents}`,
};

function constructionsOf(cuts: Cuts) {
  return cuts.rooms[0]?.constructions ?? [];
}

function floorOf(cuts: Cuts) {
  return constructionsOf(cuts).find((item) => item.surface === 'FLOOR');
}

describe('layerHeight', () => {
  it('clamps to the minimum and maximum', () => {
    expect(layerHeight(0.5)).toBe(MIN_LAYER_HEIGHT);
    expect(layerHeight(10000)).toBe(MAX_LAYER_HEIGHT);
  });

  it('uses the minimum for an unknown thickness', () => {
    expect(layerHeight(null)).toBe(MIN_LAYER_HEIGHT);
  });
});

describe('toCutConstructions', () => {
  it('maps a laminate floor into layers in the UI locale', () => {
    const cuts = makeCuts('laminate');
    const source = floorOf(cuts);
    const [view] = toCutConstructions(constructionsOf(cuts), options, 'FLOOR');
    expect(view?.surface).toBe('FLOOR');
    expect(view?.layers).toHaveLength(source?.layers.length ?? -1);
    expect(view?.layers[0]?.position).toBe('first');
    expect(view?.layers.slice(1).every((l) => l.position === 'rest')).toBe(
      true,
    );
    expect(view?.layers.map((l) => l.name)).toEqual(
      source?.layers.map((l) => l.name.uk),
    );
    expect(view?.totalThicknessMm).toBe(source?.totalThicknessMm);
  });

  it('switches names to English', () => {
    const cuts = makeCuts('laminate');
    const [view] = toCutConstructions(
      constructionsOf(cuts),
      { ...options, locale: 'en' },
      'FLOOR',
    );
    expect(view?.layers.map((l) => l.name)).toEqual(
      floorOf(cuts)?.layers.map((l) => l.name.en),
    );
  });

  it('formats prices and leaves null amounts without a price', () => {
    const cuts = makeCuts('laminate');
    const [view] = toCutConstructions(constructionsOf(cuts), options, 'FLOOR');
    floorOf(cuts)?.layers.forEach((layer, index) => {
      expect(view?.layers[index]?.price).toBe(
        layer.amountCents === null ? null : `$${layer.amountCents}`,
      );
    });
  });

  it('returns status keys and flags unknown thickness', () => {
    const cuts = makeCuts('laminate');
    const [view] = toCutConstructions(constructionsOf(cuts), options, 'FLOOR');
    floorOf(cuts)?.layers.forEach((layer, index) => {
      const layerView = view?.layers[index];
      expect(layerView?.statusKey).toBe(layer.status.toLowerCase());
      expect(layerView?.thicknessKnown).toBe(layer.thicknessMm !== null);
      expect(layerView?.thickness).toBeGreaterThanOrEqual(MIN_LAYER_HEIGHT);
      expect(layerView?.thickness).toBeLessThanOrEqual(MAX_LAYER_HEIGHT);
      expect(layerView?.role).toBe(
        layer.role === 'INSERT' ? 'insert' : 'layer',
      );
    });
  });

  it('includes inserts for a heated floor', () => {
    const [view] = toCutConstructions(
      constructionsOf(makeCuts('heatedLaminate')),
      options,
      'FLOOR',
    );
    expect(view?.layers.some((layer) => layer.role === 'insert')).toBe(true);
  });

  it('names the preceding layer as the host of an insert', () => {
    const [view] = toCutConstructions(
      constructionsOf(makeCuts('heatedLaminate')),
      options,
      'FLOOR',
    );
    const layers = view?.layers ?? [];
    const inserts = layers.filter((layer) => layer.role === 'insert');
    expect(inserts.length).toBeGreaterThan(0);
    layers.forEach((layer, index) => {
      if (layer.role === 'layer') {
        expect(layer.host).toBeNull();
        return;
      }
      const host = layers
        .slice(0, index)
        .reverse()
        .find((candidate) => candidate.role === 'layer');
      expect(layer.host).toBe(host?.name ?? null);
    });
  });

  it('leaves the host empty for an insert without a preceding layer', () => {
    const source = floorOf(makeCuts('heatedLaminate'));
    const insert = source?.layers.find((layer) => layer.role === 'INSERT');
    if (!source || !insert) {
      throw new Error('Fixture lacks a floor insert');
    }
    const [view] = toCutConstructions(
      [{ ...source, layers: [insert] }],
      options,
    );
    expect(view?.layers[0]?.host).toBeNull();
  });

  it('keeps one construction per area share', () => {
    const views = toCutConstructions(
      constructionsOf(makeCuts('shares')),
      options,
      'WALLS',
    );
    expect(views.length).toBeGreaterThan(1);
    expect(views.map((view) => view.areaShare)).toEqual(
      expect.arrayContaining([60, 40]),
    );
  });

  it('filters by surface only when asked', () => {
    const all = constructionsOf(makeCuts('laminate'));
    expect(toCutConstructions(all, options)).toHaveLength(all.length);
    expect(
      toCutConstructions(all, options, 'CEILING').every(
        (view) => view.surface === 'CEILING',
      ),
    ).toBe(true);
  });
});
