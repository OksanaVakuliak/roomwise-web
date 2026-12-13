import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { resetPricingData } from '@/stores/pricing-data';
import { axe } from '@/test/axe';
import { makeCutsVersionView, makeVersionView } from '@/test/fixtures';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { CalculationPage } from './CalculationPage';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn() },
}));
vi.mock('@/lib/monitoring/client', () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));

const get = vi.mocked(api.GET);
const post = vi.mocked(api.POST);
const catalogs = { en, uk };

describe.each(forEachLocale)('CalculationPage cuts (%s)', (locale) => {
  const lang = locale as 'en' | 'uk';
  const { Cut: cut, CalculationPage: page } = catalogs[lang];

  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    resetPricingData();
  });

  function render(version = makeCutsVersionView()) {
    return renderWithProviders(<CalculationPage version={version} />, {
      locale,
      url: '/calculations/k3m9x2q7',
    });
  }

  it('shows the frozen cut of every room without live price requests', async () => {
    const version = makeCutsVersionView();
    const { container } = render(version);

    const floorRooms = (version.cuts?.rooms ?? []).filter((room) =>
      room.constructions.some((item) => item.surface === 'FLOOR'),
    );
    expect(floorRooms.length).toBeGreaterThan(0);
    for (const room of version.rooms.filter((item) =>
      floorRooms.some((entry) => entry.roomClientId === item.clientId),
    )) {
      const heading = screen.getByRole('heading', {
        level: 2,
        name: page.cutTitle.replace('{room}', `${room.roomTypeName} 1`),
      });
      const section = heading.closest('section') as HTMLElement;
      expect(within(section).getAllByRole('list').length).toBeGreaterThan(0);
    }
    expect(screen.getAllByTestId('cut-remark').length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /^(Replace with|Замінити на)/ }),
    ).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('leaves out a room whose floor has no chosen covering', () => {
    const version = makeCutsVersionView();
    const cuts = version.cuts;
    if (!cuts) {
      throw new Error('fixture has no cuts');
    }
    render({
      ...version,
      cuts: {
        ...cuts,
        rooms: cuts.rooms.map((room) => ({
          ...room,
          constructions: room.constructions.map((construction) => ({
            ...construction,
            productId: null,
          })),
        })),
      },
    });

    expect(screen.queryByText(cut.empty)).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('cut-remark')).toHaveLength(0);
  });

  it('shows a version without cuts as before, without errors', async () => {
    const { container } = render(makeVersionView());

    expect(
      screen.queryByRole('heading', { name: new RegExp(cut.title, 'i') }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });
});
