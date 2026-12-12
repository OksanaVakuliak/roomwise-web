import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { selectProduct } from '@/lib/draft/selections';
import { runCuts } from '@/lib/engine/cuts';
import { clearEstimateCache, runEstimate } from '@/lib/engine/run-estimate';
import { moneyMinor } from '@/lib/format';
import { captureException } from '@/lib/monitoring/client';
import { useDraft } from '@/stores/draft';
import { resetExchangeRate } from '@/stores/exchange-rate';
import { usePricingData } from '@/stores/pricing-data';
import { categoryIds, productIds } from '@/test/fixtures/catalog';
import { makeInteriorDraft } from '@/test/fixtures/draft';
import { setLoadedRate } from '@/test/fixtures/exchange-rate';
import { renderWithProviders } from '@/test/render-with-providers';
import { type RoomCutsState, useRoomCuts } from './use-room-pricing';

const swapControl = vi.hoisted(() => ({ fail: false }));

vi.mock('@/lib/draft/selections', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/lib/draft/selections')>();
  return {
    ...actual,
    selectProduct: (...args: Parameters<typeof actual.selectProduct>) => {
      if (swapControl.fail) {
        throw new Error('swap failed');
      }
      return actual.selectProduct(...args);
    },
  };
});

vi.mock('@/lib/monitoring/client', () => ({ captureException: vi.fn() }));

const bathroomId = '00000000-0000-4000-8000-000000000302';

function seedHeatedDraft() {
  const draft = makeInteriorDraft();
  const heated = {
    ...draft,
    revision: 1,
    rooms: draft.rooms.map((room) =>
      room.clientId === bathroomId
        ? {
            ...room,
            heatedFloor: true,
            selections: {
              ...room.selections,
              [categoryIds.floor]: {
                productId: productIds.laminate,
                disabled: false,
                source: 'style' as const,
              },
            },
          }
        : room,
    ),
  };
  useDraft.setState(heated);
  return heated;
}

const captured = { state: { status: 'loading' } as RoomCutsState };

function Probe() {
  captured.state = useRoomCuts(bathroomId);
  return null;
}

async function readyState(currency: 'USD' | 'UAH') {
  await act(async () => {
    renderWithProviders(<Probe />, { currency });
  });
  const { state } = captured;
  if (state.status !== 'ready') {
    throw new Error(`Cuts are ${state.status}`);
  }
  return state;
}

function replacementOf(draft: ReturnType<typeof seedHeatedDraft>) {
  const { data, version } = usePricingData.getState();
  if (data === null || version === null) {
    throw new Error('No pricing data');
  }
  const input = {
    draft,
    draftRevision: draft.revision,
    pricing: data,
    pricingVersion: version,
    currency: 'UAH' as const,
  };
  const replacement = runCuts(input)
    ?.rooms.find((room) => room.roomClientId === bathroomId)
    ?.constructions.flatMap((construction) => construction.remarks)
    .find((remark) => remark.replacement)?.replacement;
  if (!replacement) {
    throw new Error('Fixture has no replacement');
  }
  return { replacement, input };
}

describe('useRoomCuts formatDelta', () => {
  beforeEach(() => {
    resetExchangeRate();
    clearEstimateCache();
    swapControl.fail = false;
    vi.mocked(captureException).mockClear();
  });

  it('shows the difference of the UAH totals when the currency is UAH', async () => {
    const draft = seedHeatedDraft();
    setLoadedRate();
    const state = await readyState('UAH');
    const { replacement, input } = replacementOf(draft);
    const before = runEstimate(input).estimate?.totals.uahKopecks ?? 0;
    const after =
      runEstimate({
        ...input,
        draft: selectProduct(
          draft,
          bathroomId,
          categoryIds.floor,
          replacement.productId,
        ),
        draftRevision: draft.revision + 1,
      }).estimate?.totals.uahKopecks ?? 0;
    const kopecks = after - before;
    const expected = `${kopecks < 0 ? '−' : '+'}${moneyMinor(
      Math.abs(kopecks),
      'UAH',
      'en',
    )}`;

    expect(state.formatDelta(categoryIds.floor, replacement)).toBe(expected);
    expect(state.formatDelta(categoryIds.floor, replacement)).toBe(expected);
  });

  it('shows the difference of the USD totals when the currency is USD', async () => {
    const draft = seedHeatedDraft();
    const state = await readyState('USD');
    const { replacement, input } = replacementOf(draft);
    const before = runEstimate(input).estimate?.totals.usdCents ?? 0;
    const after =
      runEstimate({
        ...input,
        draft: selectProduct(
          draft,
          bathroomId,
          categoryIds.floor,
          replacement.productId,
        ),
        draftRevision: draft.revision + 1,
      }).estimate?.totals.usdCents ?? 0;
    const cents = after - before;

    expect(state.formatDelta(categoryIds.floor, replacement)).toBe(
      `${cents < 0 ? '−' : '+'}${moneyMinor(Math.abs(cents), 'USD', 'en')}`,
    );
  });

  it('falls back to the converted delta when the swapped estimate fails', async () => {
    const draft = seedHeatedDraft();
    setLoadedRate();
    const state = await readyState('UAH');
    const { replacement } = replacementOf(draft);
    swapControl.fail = true;

    expect(state.formatDelta(categoryIds.floor, replacement)).toMatch(/^[+−]/);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error));
  });
});
