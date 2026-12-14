import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetExchangeRate } from '@/stores/exchange-rate';
import { axe } from '@/test/axe';
import { setLoadedRate } from '@/test/fixtures/exchange-rate';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import { DEMO_CUT_LAYERS } from '../demo-cut';
import { HomeCut } from './HomeCut';

describe('HomeCut', () => {
  beforeEach(() => {
    resetExchangeRate();
    setViewport(1440);
  });

  describe('settling animation', () => {
    const figure = () =>
      screen
        .getByRole('list', { name: 'Floor layers' })
        .closest('[class*="figure"]') as HTMLElement;

    beforeEach(() => {
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          observe() {}
          disconnect() {}
        },
      );
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top: 5000,
      } as DOMRect);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('waits below the fold to settle into view', () => {
      renderWithProviders(<HomeCut />);

      expect(figure().className).toMatch(/armed/);
    });

    it('settles when it re-renders after being armed out of view', () => {
      const { rerender } = renderWithProviders(<HomeCut />);
      expect(figure().className).toMatch(/armed/);

      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        top: 0,
      } as DOMRect);
      const matchMedia = window.matchMedia;
      window.matchMedia = ((query: string) => ({
        ...matchMedia(query),
        matches: query.includes('prefers-reduced-motion')
          ? true
          : matchMedia(query).matches,
      })) as typeof window.matchMedia;
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      rerender(<HomeCut />);
      window.matchMedia = matchMedia;
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      rerender(<HomeCut />);

      expect(figure().className).not.toMatch(/armed/);
    });

    it('stays settled when motion is reduced', () => {
      const matchMedia = window.matchMedia;
      window.matchMedia = ((query: string) => ({
        ...matchMedia(query),
        matches: query.includes('prefers-reduced-motion')
          ? true
          : matchMedia(query).matches,
      })) as typeof window.matchMedia;
      renderWithProviders(<HomeCut />);

      expect(figure().className).not.toMatch(/armed/);
    });
  });

  it('draws every floor layer from laminate down to the slab', () => {
    renderWithProviders(<HomeCut />);
    const layers = within(
      screen.getByRole('list', { name: 'Floor layers' }),
    ).getAllByRole('listitem');

    expect(layers).toHaveLength(DEMO_CUT_LAYERS.length);
    expect(layers[0]).toHaveTextContent('Laminate, 11 mm');
    expect(layers[0]).toHaveAttribute('data-kind', 'problem');
    expect(layers[5]).toHaveTextContent('Floor slab, 150 mm');
    expect(screen.getByText('217 mm to the slab')).toBeInTheDocument();
  });

  it('prices the layers per square metre in the chosen currency', () => {
    renderWithProviders(<HomeCut />);

    expect(screen.getByText('$15.42/m²')).toBeInTheDocument();
    expect(screen.getAllByText('in base')).toHaveLength(2);
  });

  it('shows hryvnias when the currency is hryvnia', () => {
    setLoadedRate();
    renderWithProviders(<HomeCut />, { currency: 'UAH' });

    expect(screen.getByText('640 ₴/m²')).toBeInTheDocument();
    expect(screen.getByText('760 ₴/m²')).toBeInTheDocument();
  });

  it('ties the first layer to the remark about heated floors', () => {
    renderWithProviders(<HomeCut />);
    const laminate = screen.getAllByRole('listitem')[0];
    const remarkId = laminate.getAttribute('aria-describedby');

    expect(remarkId).not.toBeNull();
    expect(document.getElementById(remarkId ?? '')).toHaveTextContent(
      'This covering is not rated for underfloor heating.',
    );
    expect(
      screen.getByText('Pick a covering marked “safe over cable”'),
    ).toBeInTheDocument();
  });

  it('lists three benefits', () => {
    renderWithProviders(<HomeCut />);
    const benefits = within(
      screen.getByRole('list', { name: 'What you get' }),
    ).getAllByRole('listitem');

    expect(benefits).toHaveLength(3);
    expect(benefits[0]).toHaveTextContent('3D preview of materials');
  });

  it('is translated to Ukrainian', () => {
    renderWithProviders(<HomeCut />, { locale: 'uk' });

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Видно, з чого складається кожна гривня',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('217 мм до плити')).toBeInTheDocument();
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(<HomeCut />, { locale });

    expect(await axe(container)).toHaveNoViolations();
  });
});
