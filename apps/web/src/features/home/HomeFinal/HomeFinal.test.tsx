import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { HomeFinal } from './HomeFinal';

describe('HomeFinal', () => {
  it('invites to the configurator and states the terms', () => {
    renderWithProviders(<HomeFinal />);

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Price your renovation in three minutes',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Calculate renovation' }),
    ).toHaveAttribute('href', '/en/configurator');
    expect(
      screen.getByText(/the NBU rate every day, and the estimate is free/),
    ).toBeInTheDocument();
  });

  it('is translated to Ukrainian', () => {
    renderWithProviders(<HomeFinal />, { locale: 'uk' });

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Порахуйте свій ремонт за три хвилини',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Розрахувати ремонт' }),
    ).toHaveAttribute('href', '/uk/configurator');
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = renderWithProviders(<HomeFinal />, { locale });

    expect(await axe(container)).toHaveNoViolations();
  });
});
