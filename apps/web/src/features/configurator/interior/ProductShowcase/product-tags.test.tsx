import { act, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { categoryIds } from '@/test/fixtures/catalog';
import { type DraftV1, makeInteriorDraft } from '@/test/fixtures/draft';
import { makePricingData } from '@/test/fixtures/pricing-data';
import { renderWithProviders } from '@/test/render-with-providers';
import { useRoomPricing } from '../../shell/use-room-pricing';
import { ProductShowcase } from './ProductShowcase';

vi.mock('@/lib/api/client', () => ({ api: { GET: vi.fn() } }));

const monitoring = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@/lib/monitoring/client', () => monitoring);

const tagsControl = vi.hoisted(() => ({ fail: false }));
vi.mock('@roomwise/calc-engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@roomwise/calc-engine')>();
  return {
    ...actual,
    cardTags: (...args: Parameters<typeof actual.cardTags>) => {
      if (tagsControl.fail) {
        throw new Error('tags failed');
      }
      return actual.cardTags(...args);
    },
  };
});

const rules = makePricingData().compatibilityRules ?? [];
const tagOf = (id: string, locale: 'en' | 'uk') => {
  const tag = rules.find((rule) => rule.id === id)?.tag;
  if (!tag) {
    throw new Error(`No tag for ${id}`);
  }
  return { ok: tag.ok[locale], bad: tag.bad[locale] };
};

function Harness() {
  const room = useDraft((state) => state.rooms[0]);
  const pricing = useRoomPricing();
  return (
    <ProductShowcase
      room={room}
      pricing={pricing}
      category={{ id: categoryIds.floor, name: 'Flooring' }}
      size="desktop"
      order="server"
      onUnavailable={vi.fn()}
      onOpenDetail={vi.fn()}
    />
  );
}

async function renderShowcase(draft: DraftV1, locale: 'en' | 'uk' = 'en') {
  useDraft.setState({ ...draft, revision: 1 });
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(<Harness />, { locale });
  });
  return result.container;
}

function cardNamed(root: HTMLElement, name: string) {
  const found = within(root)
    .getAllByRole('listitem')
    .find((card) => card.textContent?.includes(name));
  if (!found) {
    throw new Error(`No card named ${name}`);
  }
  return found;
}

function heatedBathroom(): DraftV1 {
  const base = makeInteriorDraft();
  return { ...base, rooms: [{ ...base.rooms[1], heatedFloor: true }] };
}

describe('ProductShowcase compatibility tags', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
    vi.mocked(api.GET).mockReset();
    tagsControl.fail = false;
    monitoring.captureException.mockClear();
  });

  it.each(['en', 'uk'] as const)(
    'tags cards with the text of the rule data in %s',
    async (locale) => {
      const slot = await renderShowcase(heatedBathroom(), locale);
      const heated = tagOf('cr-heated-floor', locale);

      expect(cardNamed(slot, 'Oak Natural Laminate')).toHaveTextContent(
        heated.bad,
      );
      expect(cardNamed(slot, 'Stone Grey Porcelain Tile')).toHaveTextContent(
        heated.ok,
      );
    },
  );

  it('prefers a bad tag over an ok one when several rules apply', async () => {
    const slot = await renderShowcase(heatedBathroom());
    const wet = tagOf('cr-wet-room', 'en');
    const heated = tagOf('cr-heated-floor', 'en');
    const laminate = cardNamed(slot, 'Oak Natural Laminate');

    expect(laminate).toHaveTextContent(heated.bad);
    expect(laminate).not.toHaveTextContent(heated.ok);
    expect(laminate).not.toHaveTextContent(wet.ok);
  });

  it('shows no tag when no rule applies to the room', async () => {
    const slot = await renderShowcase(makeInteriorDraft());
    const heated = tagOf('cr-heated-floor', 'en');

    expect(slot).not.toHaveTextContent(heated.bad);
    expect(slot).not.toHaveTextContent(heated.ok);
  });

  it('keeps the cards without tags and reports the error when tagging fails', async () => {
    tagsControl.fail = true;
    const slot = await renderShowcase(heatedBathroom());
    const heated = tagOf('cr-heated-floor', 'en');

    expect(cardNamed(slot, 'Oak Natural Laminate')).toBeInTheDocument();
    expect(slot).not.toHaveTextContent(heated.bad);
    expect(slot).not.toHaveTextContent(heated.ok);
    expect(monitoring.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'tags failed' }),
    );
  });
});
