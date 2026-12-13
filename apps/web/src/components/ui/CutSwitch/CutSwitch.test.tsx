import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  forEachTheme,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { CutSwitch } from './CutSwitch';

const catalogs = { en, uk };

function renderSwitch(
  locale: 'en' | 'uk',
  value: 'FLOOR' | 'WALLS' | 'CEILING' = 'FLOOR',
  onValueChange = vi.fn(),
  theme: 'light' | 'dark' = 'light',
) {
  const text = catalogs[locale].ShowcaseSectionCut;
  return renderWithProviders(
    <CutSwitch
      label={text.switchLabel}
      value={value}
      labels={{
        FLOOR: text.switchFloor,
        WALLS: text.switchWalls,
        CEILING: text.switchCeiling,
      }}
      onValueChange={onValueChange}
    />,
    { locale, theme },
  );
}

describe('CutSwitch', () => {
  it.each(forEachLocale)('offers floor, walls and ceiling in %s', (locale) => {
    renderSwitch(locale, 'WALLS');
    const text = catalogs[locale].ShowcaseSectionCut;

    expect(
      screen.getByRole('group', { name: text.switchLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual([text.switchFloor, text.switchWalls, text.switchCeiling]);
    expect(
      screen.getByRole('button', { name: text.switchWalls }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: text.switchFloor }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it.each(forEachLocale)('reports the chosen construction in %s', (locale) => {
    const onValueChange = vi.fn();
    renderSwitch(locale, 'FLOOR', onValueChange);
    const text = catalogs[locale].ShowcaseSectionCut;

    fireEvent.click(screen.getByRole('button', { name: text.switchCeiling }));

    expect(onValueChange).toHaveBeenCalledWith('CEILING');
  });

  it('has no drafting letters in the labels', () => {
    renderSwitch('uk');

    expect(screen.getByRole('group').textContent).not.toMatch(/[АБВ]–[АБВ]/);
  });

  describe('accessibility', () => {
    it.each(
      forEachLocale.flatMap(([locale]) =>
        forEachTheme.map(([theme]) => [locale, theme] as const),
      ),
    )('has no violations in %s, %s theme', async (locale, theme) => {
      const { container } = renderSwitch(locale, 'FLOOR', vi.fn(), theme);

      expect(await axe(container)).toHaveNoViolations();
    });
  });
});
