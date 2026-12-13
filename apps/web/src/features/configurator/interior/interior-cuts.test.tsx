import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { categoryIds } from '@/test/fixtures/catalog';
import { makePricingWithWallCuts } from '@/test/fixtures/cuts';
import { forEachLocale } from '@/test/render-with-providers';
import { catalogs, livingId, renderStep } from './interior-step.helpers';

vi.mock('@/lib/api/client', () => ({ api: { GET: vi.fn() } }));

const url = (categoryId: string) =>
  `/configurator/interior?room=${livingId}&category=${categoryId}`;

describe('construction cut by category', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
    vi.mocked(api.GET).mockReset();
  });

  it.each(forEachLocale)(
    'follows the category tab: floor, walls, ceiling in %s',
    async (locale) => {
      await renderStep(url(categoryIds.floor), {
        locale,
        pricing: makePricingWithWallCuts(),
      });
      const text = catalogs[locale];

      expect(
        screen.getByRole('heading', { name: text.Cut.title }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: text.Surface.WALLS }));
      expect(
        await screen.findByRole('heading', { name: text.Cut.titleWalls }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: text.Cut.title }),
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: text.Surface.CEILING }));
      expect(
        await screen.findByRole('heading', { name: text.Cut.titleCeiling }),
      ).toBeInTheDocument();
    },
  );

  it('shows no switch while the category determines the construction', async () => {
    await renderStep(url(categoryIds.walls), {
      locale: 'en',
      pricing: makePricingWithWallCuts(),
    });

    expect(
      screen.getByRole('heading', { name: catalogs.en.Cut.titleWalls }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: catalogs.en.Cut.switchLabel }),
    ).not.toBeInTheDocument();
  });
});
