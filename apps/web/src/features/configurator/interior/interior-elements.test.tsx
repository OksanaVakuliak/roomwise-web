import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { axe } from '@/test/axe';
import { categoryIds } from '@/test/fixtures/catalog';
import { makeElementCatalog } from '@/test/fixtures/elements';
import {
  createTestQueryClient,
  forEachLocale,
} from '@/test/render-with-providers';
import {
  bedroomId,
  catalogs,
  categoryRows,
  livingId,
  noLandmarkRule,
  renderStep,
  rowButton,
  type StepOptions,
} from './interior-step.helpers';

vi.mock('@/lib/api/client', () => ({ api: { GET: vi.fn() } }));

const elements = makeElementCatalog();
const windowName = elements.types.find((type) => type.kind === 'WINDOW')?.name;

function renderElementsStep(url: string, options: StepOptions = {}) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['elements'], { catalog: elements, etag: null });
  return renderStep(url, { queryClient, ...options });
}

const tab = (name: string) => screen.getByRole('tab', { name });
const click = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element);
  });

describe('InteriorStep elements tab', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
    vi.mocked(api.GET).mockReset();
  });

  it('is the last tab, lives in the URL and is left by choosing walls', async () => {
    const labels = catalogs.en;
    const { location } = await renderElementsStep(
      `/configurator/interior?room=${livingId}`,
    );
    expect(screen.getAllByRole('tab').at(-1)).toHaveTextContent(
      labels.RoomElements.tab,
    );

    await click(tab(labels.RoomElements.tab));

    expect(location().searchParams.get('category')).toBe('elements');
    expect(tab(labels.RoomElements.tab)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.queryByLabelText(labels.ProductShowcase.sortLabel),
    ).not.toBeInTheDocument();
    expect(
      categoryRows().filter((row) => rowButton(row).ariaCurrent === 'true'),
    ).toHaveLength(0);

    await click(tab(labels.Surface.WALLS));

    expect(location().searchParams.get('category')).toBe(categoryIds.walls);
    expect(
      screen.queryByRole('group', { name: labels.RoomElements.openings }),
    ).not.toBeInTheDocument();
  });

  it('stays chosen when the room redirect repeats before it settles', async () => {
    const { router, location } = await renderElementsStep(
      `/configurator/interior?room=${livingId}`,
    );
    const pending: string[] = [];
    router.replace.mockImplementation((href) => {
      pending.push(href);
    });
    const lastQuery = () => {
      const { searchParams } = new URL(pending.at(-1) ?? '', location());
      return Object.fromEntries(searchParams);
    };

    await act(async () => useDraft.getState().removeRoom(livingId));
    const [{ clientId: room }] = useDraft.getState().rooms;
    expect(lastQuery()).toEqual({ room });

    await click(tab(catalogs.en.RoomElements.tab));
    expect(lastQuery()).toEqual({ room, category: 'elements' });

    await act(async () => useDraft.getState().updateRoom(room, { lengthM: 5 }));
    expect(pending).toHaveLength(3);
    expect(lastQuery()).toEqual({ room, category: 'elements' });
  });

  it('is left by choosing a row of the chosen list', async () => {
    const { location } = await renderElementsStep(
      `/configurator/interior?room=${livingId}&category=elements`,
    );

    await click(rowButton(categoryRows()[1]));

    expect(location().searchParams.get('category')).toBe(categoryIds.walls);
  });

  it('shows the count of the store and stays open in another room', async () => {
    const { location } = await renderElementsStep(
      `/configurator/interior?room=${livingId}&category=elements`,
    );
    const windows = () =>
      screen.getByRole('group', { name: windowName?.en ?? '' });

    await click(
      within(windows()).getByRole('button', {
        name: `Add: ${windowName?.en}`,
      }),
    );

    const living = useDraft
      .getState()
      .rooms.find((room) => room.clientId === livingId);
    const stored = living?.elements?.filter(({ clientId }) =>
      clientId.includes(':WINDOW:'),
    );
    expect(stored).toHaveLength(2);
    expect(windows()).toHaveTextContent('2');

    const switcher = screen.getByRole('group', {
      name: catalogs.en.InteriorStep.switcherLabel,
    });
    await click(within(switcher).getByRole('button', { name: /Bedroom/ }));

    expect(location().searchParams.get('room')).toBe(bedroomId);
    expect(location().searchParams.get('category')).toBe('elements');
    expect(windows()).toHaveTextContent('1');
  });

  it('sits inside the sheet on a phone', async () => {
    await renderElementsStep(
      `/configurator/interior?room=${livingId}&category=elements`,
      { viewport: 375 },
    );

    await click(
      screen.getByRole('button', { name: catalogs.en.ChosenList.openPicker }),
    );

    expect(
      within(screen.getByRole('dialog')).getByRole('tab', {
        name: catalogs.en.RoomElements.tab,
      }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it.each(forEachLocale)(
    'has no accessibility violations in %s',
    async (locale) => {
      const { container } = await renderElementsStep(
        `/configurator/interior?room=${livingId}&category=elements`,
        { locale },
      );

      expect(await axe(container, noLandmarkRule)).toHaveNoViolations();
    },
  );
});
