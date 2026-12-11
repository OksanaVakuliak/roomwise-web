import { cuts, estimate } from '@roomwise/calc-engine';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeEmptyDraft,
  makeInteriorDraft,
  makePricingData,
} from '@/test/fixtures';
import { makeCuts, makeCutsConfiguration } from '@/test/fixtures/cuts';
import type { DraftV1 } from '@/test/fixtures/draft';
import { layerKopecks, runCuts } from './cuts';
import { clearEstimateCache } from './run-estimate';

const pricing = makePricingData();

function run(draft: DraftV1, draftRevision = 1) {
  return runCuts({
    draft,
    draftRevision,
    pricing,
    pricingVersion: pricing.version,
    currency: 'UAH',
  });
}

beforeEach(clearEstimateCache);

describe('runCuts', () => {
  it('returns null while the draft has no configuration', () => {
    expect(run(makeEmptyDraft())).toBeNull();
  });

  it('builds a floor construction for a laminate draft', () => {
    const draft = makeInteriorDraft();
    const result = run(draft);
    const construction = result?.rooms
      .find((entry) => entry.roomClientId === draft.rooms[0]?.clientId)
      ?.constructions.find((entry) => entry.surface === 'FLOOR');
    expect(construction).toBeDefined();
    expect(construction?.layers.length).toBeGreaterThan(0);
  });

  it('returns the same reference for the same revision and version', () => {
    const draft = makeInteriorDraft();
    expect(run(draft, 2)).toBe(run(draft, 2));
  });

  it('computes anew when the revision changes', () => {
    const draft = makeInteriorDraft();
    expect(run(draft, 3)).not.toBe(run(draft, 4));
  });
});

describe('layerKopecks', () => {
  const data = makePricingData();
  const rate = data.exchangeRate?.rate ?? null;

  it.each(['laminate', 'heatedLaminate'] as const)(
    'splits the estimate kopecks of the %s floor across new layers',
    (scenario) => {
      const configuration = makeCutsConfiguration(scenario);
      const result = estimate(configuration, data);
      const lines = new Map(result.lines.map((line) => [line.id, line]));
      const layers =
        cuts(configuration, data, result).rooms[0]?.constructions[0]?.layers ??
        [];
      const priced = layers.filter((layer) => layer.sources.length > 0);
      const sourceLines = new Set(
        priced.flatMap((layer) => layer.sources.map((source) => source.lineId)),
      );
      const expected = [...sourceLines].reduce(
        (sum, id) => sum + (lines.get(id)?.amountUahKopecks ?? 0),
        0,
      );
      const total = priced.reduce(
        (sum, layer) => sum + (layerKopecks(layer, lines, rate) ?? Number.NaN),
        0,
      );
      expect(rate).not.toBeNull();
      expect(total).toBe(expected);
    },
  );

  it('gives no kopecks when the source line is missing', () => {
    const layer = makeCuts('laminate').rooms[0]?.constructions[0]?.layers[0];
    expect(layer && layerKopecks(layer, new Map(), rate)).toBeNull();
  });
});
