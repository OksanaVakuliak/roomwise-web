import {
  type Cuts,
  convertCentsToKopecks,
  cuts,
  type EstimateLine,
  estimate,
} from '@roomwise/calc-engine';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeEmptyDraft,
  makeInteriorDraft,
  makePricingData,
} from '@/test/fixtures';
import { makeCuts, makeCutsConfiguration } from '@/test/fixtures/cuts';
import type { DraftV1 } from '@/test/fixtures/draft';
import { type CutLayerData, cutsKopecks, runCuts } from './cuts';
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

describe('cutsKopecks', () => {
  const data = makePricingData();
  const rate = data.exchangeRate?.rate ?? null;

  it.each(['laminate', 'heatedLaminate'] as const)(
    'splits the estimate kopecks of the %s floor across its layers',
    (scenario) => {
      const configuration = makeCutsConfiguration(scenario);
      const result = estimate(configuration, data);
      const lines = new Map(result.lines.map((line) => [line.id, line]));
      const cutsResult = cuts(configuration, data, result);
      const kopecks = cutsKopecks(cutsResult, lines, rate);
      const layers =
        cutsResult.rooms[0]?.constructions[0]?.layers.filter(
          (layer) => layer.sources.length > 0,
        ) ?? [];
      const sourceLines = new Set(
        layers.flatMap((layer) => layer.sources.map((source) => source.lineId)),
      );
      const expected = [...sourceLines].reduce(
        (sum, id) => sum + (lines.get(id)?.amountUahKopecks ?? 0),
        0,
      );
      const total = layers.reduce(
        (sum, layer) => sum + (kopecks.get(layer) ?? Number.NaN),
        0,
      );
      expect(rate).not.toBeNull();
      expect(total).toBe(expected);
    },
  );

  function withLayers(amounts: number[], lineId: string): Cuts {
    const base = makeCuts('laminate');
    const room = base.rooms[0];
    const construction = room?.constructions[0];
    const template = construction?.layers[0];
    if (!room || !construction || !template) {
      throw new Error('fixture without layers');
    }
    return {
      rooms: amounts.map((amountCents, index) => ({
        ...room,
        roomClientId: `room-${index}`,
        constructions: [
          {
            ...construction,
            layers: [
              {
                ...template,
                key: `layer-${index}`,
                amountCents,
                sources: [{ lineId }],
              },
            ],
          },
        ],
      })),
    };
  }

  function line(amountCents: number, amountUahKopecks: number): EstimateLine {
    const [first] = estimate(makeCutsConfiguration('laminate'), data).lines;
    if (!first) {
      throw new Error('estimate without lines');
    }
    return { ...first, id: 'shared', amountCents, amountUahKopecks };
  }

  it('gives each room its share of an option line, summing to the line', () => {
    const shared = withLayers([24000, 16000], 'shared');
    const kopecks = cutsKopecks(
      shared,
      new Map([['shared', line(40000, 1600001)]]),
      rate,
    );
    const values = shared.rooms.map((room) =>
      kopecks.get(room.constructions[0]?.layers[0] as CutLayerData),
    );
    expect(values).toEqual([960001, 640000]);
  });

  it.each([
    ['covers only part of the line', 4000, 160000],
    ['comes from a zero-cent line', 0, 0],
  ])('converts at the rate when the layer %s', (_, lineCents, lineKopecks) => {
    const partial = withLayers([1000], 'shared');
    const kopecks = cutsKopecks(
      partial,
      new Map([['shared', line(lineCents, lineKopecks)]]),
      rate,
    );
    expect(
      kopecks.get(
        partial.rooms[0]?.constructions[0]?.layers[0] as CutLayerData,
      ),
    ).toBe(convertCentsToKopecks(1000, rate ?? '0'));
  });

  it('splits linked lines exactly when a layer also takes a prep share', () => {
    const linked = withLayers([700, 500], 'shared');
    const [first, second] = linked.rooms.map(
      (room) => room.constructions[0]?.layers[0] as CutLayerData,
    );
    if (!first || !second) {
      throw new Error('layers missing');
    }
    first.sources = [
      { lineId: 'shared' },
      { lineId: 'prep', component: 'PREP' },
    ];
    second.sources = [{ lineId: 'prep', component: 'PREP' }];
    const kopecks = cutsKopecks(
      linked,
      new Map([
        ['shared', line(400, 16003)],
        ['prep', { ...line(800, 32001), id: 'prep' }],
      ]),
      rate,
    );
    expect((kopecks.get(first) ?? 0) + (kopecks.get(second) ?? 0)).toBe(48004);
  });

  it('falls back to the exchange rate when the source line is missing', () => {
    const missing = withLayers([1000], 'absent');
    const kopecks = cutsKopecks(missing, new Map(), rate);
    expect(
      kopecks.get(
        missing.rooms[0]?.constructions[0]?.layers[0] as CutLayerData,
      ),
    ).toBeGreaterThan(0);
  });
});
