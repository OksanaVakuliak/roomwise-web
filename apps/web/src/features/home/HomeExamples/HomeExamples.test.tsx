import { act, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetExchangeRate } from '@/stores/exchange-rate';
import { usePreferences } from '@/stores/preferences';
import { axe } from '@/test/axe';
import { setLoadedRate } from '@/test/fixtures/exchange-rate';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import { HomeExamples } from './HomeExamples';

function cards() {
  return screen.getAllByRole('listitem');
}

describe('HomeExamples', () => {
  beforeEach(() => {
    resetExchangeRate();
    setViewport(1440);
  });

  it('shows three cards that open the saved estimates', () => {
    renderWithProviders(<HomeExamples />);

    expect(cards()).toHaveLength(3);
    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual([
      '/en/calculations/1gwrJXllmlHIrxkJfGFS9A/v/1',
      '/en/calculations/Af7023do5zGlsm-Shb0rhw/v/1',
      '/en/calculations/-Lpq5gB_zLS_SD-DBcOIqQ/v/1',
    ]);
  });

  it('names each link after its card', () => {
    renderWithProviders(<HomeExamples />);

    expect(
      screen.getByRole('link', { name: 'Open estimate: Studio' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open estimate: Separate bathroom' }),
    ).toBeInTheDocument();
  });

  it('describes the area and the rooms of every card', () => {
    renderWithProviders(<HomeExamples />);

    expect(within(cards()[0]).getByText('32 m² · 2 rooms')).toBeInTheDocument();
    expect(within(cards()[1]).getByText('58 m² · 5 rooms')).toBeInTheDocument();
    expect(within(cards()[2]).getByText('4.5 m² · 1 room')).toBeInTheDocument();
  });

  it('shows the stored dollar total of each snapshot', () => {
    renderWithProviders(<HomeExamples />);

    expect(within(cards()[0]).getByText('$8,387.34')).toBeInTheDocument();
    expect(within(cards()[1]).getByText('$15,902.70')).toBeInTheDocument();
    expect(within(cards()[2]).getByText('$2,308.35')).toBeInTheDocument();
  });

  it('shows the stored hryvnia total without converting by the current rate', () => {
    setLoadedRate();
    renderWithProviders(<HomeExamples />, { currency: 'UAH' });

    expect(within(cards()[0]).getByText('379,563.19 ₴')).toBeInTheDocument();
    expect(within(cards()[1]).getByText('719,665.54 ₴')).toBeInTheDocument();
    expect(within(cards()[2]).getByText('104,462.78 ₴')).toBeInTheDocument();
  });

  it('switches the totals when the currency changes', () => {
    setLoadedRate();
    renderWithProviders(<HomeExamples />);
    expect(within(cards()[0]).getByText('$8,387.34')).toBeInTheDocument();

    act(() => usePreferences.setState({ currency: 'UAH' }));
    expect(within(cards()[0]).getByText('379,563.19 ₴')).toBeInTheDocument();
    expect(within(cards()[0]).queryByText('$8,387.34')).toBeNull();
  });

  it('is translated to Ukrainian', () => {
    renderWithProviders(<HomeExamples />, { locale: 'uk' });

    expect(
      screen.getByRole('heading', { level: 2, name: 'Приклади розрахунків' }),
    ).toBeInTheDocument();
    expect(
      within(cards()[1]).getByText('58 м² · 5 приміщень'),
    ).toBeInTheDocument();
    expect(
      within(cards()[2]).getByText('4,5 м² · 1 приміщення'),
    ).toBeInTheDocument();
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(<HomeExamples />, { locale });

    expect(await axe(container)).toHaveNoViolations();
  });
});
