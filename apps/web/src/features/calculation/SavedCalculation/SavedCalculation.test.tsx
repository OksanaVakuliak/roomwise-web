import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { ELEMENTS_PATH } from '@/lib/api/elements';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { useDraft } from '@/stores/draft';
import { resetPricingData, seedPricingData } from '@/stores/pricing-data';
import { axe } from '@/test/axe';
import {
  calculationIds,
  elementTypeIds,
  makeElementsVersionView,
  makeVersionView,
  type VersionView,
} from '@/test/fixtures';
import { makePricingData } from '@/test/fixtures/pricing-data';
import {
  createTestQueryClient,
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { SavedCalculation } from './SavedCalculation';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn() },
}));
vi.mock('@/lib/monitoring/client', () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));
vi.mock('@/stores/pricing-data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/pricing-data')>()),
  checkPricingData: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/room-3d/support', () => ({
  isWebGlSupported: () => false,
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const { publicId } = calculationIds;
const fetchMock = vi.fn();

const ok = (data: unknown) => ({ data, response: { status: 200 } });

const text = {
  en: { rooms: 'Rooms', door: 'Saved door 7', window: 'Saved window 7' },
  uk: {
    rooms: 'Приміщення',
    door: 'Двері зі знімка',
    window: 'Вікно зі знімка',
  },
} as const;

function renamed(locale: 'en' | 'uk'): VersionView {
  const version = makeElementsVersionView();
  for (const type of version.elements?.types ?? []) {
    if (type.id === elementTypeIds.DOOR_INTERIOR) {
      type.name[locale] = text[locale].door;
    }
    if (type.id === elementTypeIds.WINDOW) {
      type.name[locale] = text[locale].window;
    }
  }
  return version;
}

async function renderSaved(locale: 'en' | 'uk' = 'en') {
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(<SavedCalculation publicId={publicId} />, {
      locale,
      queryClient: createTestQueryClient(),
      url: `/calculations/${publicId}`,
    });
  });
  return result;
}

const elementRequests = () =>
  [...fetchMock.mock.calls, ...get.mock.calls].filter(([path]) =>
    String(path).includes(ELEMENTS_PATH),
  );

describe('elements of a saved calculation', () => {
  beforeEach(() => {
    get.mockReset();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    resetWarmup();
    useWarmup.setState({ server: 'ready' });
    useDraft.getState().reset();
    seedPricingData(makePricingData(), null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetPricingData();
  });

  describe.each(forEachLocale)('in %s', (locale) => {
    const t = text[locale];

    it('describes the elements with the names saved in the snapshot', async () => {
      get.mockResolvedValue(ok(renamed(locale)));
      const { container } = await renderSaved(locale);

      const section = await screen.findByRole('region', { name: t.rooms });
      const list = await within(section).findByRole('list');
      expect(list).toHaveTextContent(t.door);
      expect(list).toHaveTextContent(t.window);
      expect(section.textContent).not.toMatch(/\$|₴|грн/);
      expect(elementRequests()).toEqual([]);
      expect(await axe(container)).toHaveNoViolations();
    });

    it('switches the preview to the room of the chosen thumbnail', async () => {
      get.mockResolvedValue(ok(renamed(locale)));
      await renderSaved(locale);

      const section = await screen.findByRole('region', { name: t.rooms });
      const group = within(section).getByRole('group', { name: t.rooms });
      const [, bathroom] = within(group).getAllByRole('button');
      const list = await within(section).findByRole('list');
      expect(list).toHaveTextContent(t.window);

      await act(async () => {
        fireEvent.click(bathroom as HTMLElement);
      });

      const next = within(section).getByRole('list');
      expect(next).toHaveTextContent(t.door);
      expect(next).not.toHaveTextContent(t.window);
      expect(elementRequests()).toEqual([]);
    });
  });

  it('opens a snapshot without elements as before', async () => {
    get.mockResolvedValue(ok(makeVersionView()));
    await renderSaved();

    await screen.findByText('Oak Natural Laminate');
    expect(
      screen.queryByRole('region', { name: 'Rooms' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(elementRequests()).toEqual([]);
  });
});
