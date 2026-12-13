import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetExchangeRate } from '@/stores/exchange-rate';
import { axe } from '@/test/axe';
import { setLoadedRate } from '@/test/fixtures/exchange-rate';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import { flatCost, ROOM_IDS, roomCost } from '../demo-flat';
import { HomeHero } from './HomeHero';

const usd = (cents: number) =>
  `$${Math.round(cents / 100).toLocaleString('en')}`;

function panel() {
  return screen.getByRole('region', { name: 'Estimated renovation cost' });
}

describe('HomeHero', () => {
  beforeEach(() => {
    resetExchangeRate();
    setViewport(1440);
    const base = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      ...base(query),
      matches: true,
    })) as typeof window.matchMedia;
  });

  it('shows the whole flat first and leads the call to action to the configurator', () => {
    renderWithProviders(<HomeHero />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Calculate renovation' }),
    ).toHaveAttribute('href', '/en/configurator');
    expect(within(panel()).getByText('Whole flat')).toBeInTheDocument();
    expect(within(panel()).getByText(usd(flatCost('oak').total))).toBeVisible();
  });

  it('shows the room estimate on click and the flat again on a second click', () => {
    renderWithProviders(<HomeHero />);
    const bathroom = screen.getByRole('button', { name: /^Bathroom/ });

    fireEvent.click(bathroom);
    expect(bathroom).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText('Bathroom')).toBeInTheDocument();
    expect(
      within(panel()).getByText(usd(roomCost('bath', 'oak').total)),
    ).toBeVisible();

    fireEvent.click(bathroom);
    expect(bathroom).toHaveAttribute('aria-pressed', 'false');
    expect(within(panel()).getByText('Whole flat')).toBeInTheDocument();
  });

  it('selects a room from the keyboard', () => {
    renderWithProviders(<HomeHero />);
    const kitchen = screen.getByRole('button', { name: /^Kitchen/ });

    fireEvent.keyDown(kitchen, { key: 'Enter' });
    expect(within(panel()).getByText('Kitchen')).toBeInTheDocument();
    fireEvent.keyDown(kitchen, { key: ' ' });
    expect(within(panel()).getByText('Whole flat')).toBeInTheDocument();
  });

  it('exposes every room as a button', () => {
    renderWithProviders(<HomeHero />);

    expect(screen.getAllByRole('button')).toHaveLength(ROOM_IDS.length);
  });

  it('recalculates when the floor changes', () => {
    renderWithProviders(<HomeHero />);

    fireEvent.click(screen.getByRole('radio', { name: /Walnut/ }));
    expect(screen.getByRole('radio', { name: /Walnut/ })).toBeChecked();
    expect(
      within(panel()).getByText(usd(flatCost('walnut').total)),
    ).toBeVisible();
  });

  it('keeps the hall unchanged by the floor', () => {
    renderWithProviders(<HomeHero />);

    fireEvent.click(screen.getByRole('button', { name: /^Hall/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Ash/ }));
    expect(
      within(panel()).getByText(usd(roomCost('hall', 'ash').total)),
    ).toBeVisible();
    expect(roomCost('hall', 'ash')).toEqual(roomCost('hall', 'oak'));
  });

  it('shows hryvnias at the fallback rate when no rate is loaded', () => {
    renderWithProviders(<HomeHero />, { currency: 'UAH' });

    expect(panel().textContent).toContain('₴');
    expect(panel().textContent).not.toContain('$');
  });

  it('uses the loaded exchange rate for hryvnias', () => {
    setLoadedRate();
    renderWithProviders(<HomeHero />, { currency: 'UAH' });
    const { base, materials, engineering } = flatCost('oak');
    const expected = [base, materials, engineering].reduce(
      (sum, cents) => sum + Math.round((cents / 100) * 41.5),
      0,
    );

    expect(
      within(panel()).getByText(`${expected.toLocaleString('en')} ₴`),
    ).toBeVisible();
  });

  it('is translated to Ukrainian', () => {
    renderWithProviders(<HomeHero />, { locale: 'uk' });

    expect(
      screen.getByRole('link', { name: 'Розрахувати ремонт' }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('region', { name: 'Приблизна вартість ремонту' }),
      ).getByText('Уся квартира'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^Вітальня, 22,7/ }),
    ).toBeInTheDocument();
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(<HomeHero />, { locale });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no axe violations with a room selected', async () => {
    const { container } = renderWithProviders(<HomeHero />);

    fireEvent.click(screen.getByRole('button', { name: /^Bathroom/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
