import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeEmptyDraft,
  makeInteriorDraft,
  makePricingData,
} from '@/test/fixtures';
import type { DraftV1 } from '@/test/fixtures/draft';
import { runCuts } from './cuts';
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
