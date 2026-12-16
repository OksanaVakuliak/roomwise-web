import { act, fireEvent, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes } from 'react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CONFIGURATOR_PATH } from '@/config/routes';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import HomePage, { generateMetadata } from './page';

vi.mock('next-intl/server', () => ({
  setRequestLocale: vi.fn(),
  getTranslations: async ({ locale }: { locale: 'en' | 'uk' }) => {
    const { default: messages } = await import(
      `../../../../messages/${locale}.json`
    );
    return (key: string) => messages.Home.meta[key];
  },
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  getPathname: ({ href, locale }: { href: string; locale: string }) =>
    `/${locale}${href}`,
  Link: ({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={`/en${href}`} {...rest} />
  ),
}));

async function renderPage(locale: 'en' | 'uk' = 'en') {
  let result!: ReturnType<typeof renderWithProviders>;

  await act(async () => {
    result = renderWithProviders(
      <Suspense>
        <HomePage params={Promise.resolve({ locale })} />
      </Suspense>,
      { locale },
    );
  });

  return result;
}

describe('HomePage', () => {
  it.each([
    ['en', '/en'],
    ['uk', '/uk'],
  ] as const)('declares alternates for %s', async (locale, canonical) => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale }),
    });

    expect(metadata.alternates).toEqual({
      canonical,
      languages: { en: '/en', uk: '/uk', 'x-default': '/' },
    });
  });

  it.each(['en', 'uk'] as const)(
    'describes the page for sharing in %s',
    async (locale) => {
      const metadata = await generateMetadata({
        params: Promise.resolve({ locale }),
      });

      expect(metadata.title).toMatch(/^Roomwise: /);
      expect(metadata.description).toEqual(expect.any(String));
      expect(metadata.description).not.toMatch(/NBU|НБУ/);
      expect(metadata.openGraph).toMatchObject({
        type: 'website',
        title: metadata.title,
        url: `/${locale}`,
        locale,
      });
      expect(metadata.twitter).toMatchObject({
        card: 'summary_large_image',
        title: metadata.title,
      });
    },
  );

  it('has exactly one h1', async () => {
    await renderPage();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('starts the step tape at A0 and opens only the first configurator step', async () => {
    await renderPage();

    const tape = screen.getByRole('navigation', {
      name: 'Configurator steps',
    });
    const items = within(tape).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(items[0]).toHaveTextContent('A0');
    expect(items[0].querySelector('[aria-current="step"]')).not.toBeNull();
    const buttons = within(tape).getAllByRole('button');
    expect(buttons[0]).toHaveTextContent('A1');
    expect(buttons[0]).toBeEnabled();
    for (const button of buttons.slice(1)) {
      expect(button).toBeDisabled();
    }
    fireEvent.click(buttons[0]);
    expect(router.push).toHaveBeenCalledWith('/configurator/object');
  });

  it('leads the call to action to the configurator', async () => {
    await renderPage();

    const links = screen.getAllByRole('link', { name: 'Calculate renovation' });

    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('href', `/en${CONFIGURATOR_PATH}`);
    }
  });

  it('shows the demo plan and its estimate', async () => {
    await renderPage();

    expect(screen.getByText('Whole flat')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });

  it('is translated to Ukrainian', async () => {
    await renderPage('uk');

    expect(
      screen.getAllByRole('link', { name: 'Розрахувати ремонт' }),
    ).toHaveLength(2);
  });

  it.each(forEachLocale)('has no axe violations in %s', async (locale) => {
    const { container } = await renderPage(locale);

    expect(await axe(container)).toHaveNoViolations();
  });
});
