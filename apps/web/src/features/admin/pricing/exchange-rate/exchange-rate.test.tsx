import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import {
  type AdminExchangeRate,
  makeManualExchangeRate,
  makeNbuExchangeRate,
  makeStaleExchangeRate,
} from '@/test/fixtures/admin/exchange-rate';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { ExchangeRate } from './index';

vi.setConfig({ testTimeout: 15_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const put = vi.mocked(api.PUT) as unknown as ReturnType<typeof vi.fn>;
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

const rateUrl = '/api/v1/admin/pricing/exchange-rate';
const ok = (data: unknown) => ({ data, response: { status: 200 } });

let current: AdminExchangeRate = makeNbuExchangeRate();

const catalogs = { en, uk };
const texts = (locale: Locale) =>
  catalogs[locale as 'en' | 'uk'].AdminPricing.exchangeRate;

function renderPage(locale: Locale, status: AdminExchangeRate) {
  current = status;
  get.mockImplementation((path: string) =>
    path === rateUrl
      ? Promise.resolve(ok(current))
      : path === '/api/v1/admin/auth/me'
        ? Promise.resolve(ok(makeAdminMe()))
        : Promise.reject(new Error(`unexpected GET ${path}`)),
  );
  return renderWithProviders(
    <AdminSessionProvider>
      <ExchangeRate />
    </AdminSessionProvider>,
    { locale, url: '/admin/pricing/exchange-rate' },
  );
}

const toastMessages = () =>
  useToasts.getState().items.map((item) => item.message);

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
});

describe.each(forEachLocale)('ExchangeRate (%s)', (locale) => {
  const t = texts(locale);

  it('shows the NBU rate without a warning, axe clean', async () => {
    const { container } = renderPage(locale, makeNbuExchangeRate());
    expect(
      await screen.findByRole('heading', { level: 1, name: t.title }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText(/NBU|НБУ/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/41[.,]50/).length).toBeGreaterThan(0);
    expect(screen.getByText(t.notSet)).toBeInTheDocument();
    expect(screen.queryByText(t.staleTitle)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t.cancel.button }),
    ).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the manual rate and the cancel action', async () => {
    renderPage(locale, makeManualExchangeRate());
    expect(
      await screen.findByRole('button', { name: t.cancel.button }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/42[.,]00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/41[.,]50/).length).toBeGreaterThan(0);
  });

  it('warns when the NBU rate is stale and shows the last error', async () => {
    const { container } = renderPage(locale, makeStaleExchangeRate());
    expect(await screen.findByText(t.staleTitle)).toBeInTheDocument();
    expect(screen.getByText(/NBU request timed out/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('rejects an invalid manual rate without calling the API', async () => {
    renderPage(locale, makeNbuExchangeRate());
    const input = await screen.findByLabelText(t.form.label);
    for (const bad of [
      '',
      '0',
      'abc',
      '41.12345',
      '-3',
      '123456789',
      '123456789.5',
    ]) {
      fireEvent.change(input, { target: { value: bad } });
      fireEvent.click(screen.getByRole('button', { name: t.form.submit }));
      expect(await screen.findByText(t.form.invalid)).toBeInTheDocument();
    }
    expect(put).not.toHaveBeenCalled();
  });

  it('sets a manual rate', async () => {
    renderPage(locale, makeNbuExchangeRate());
    put.mockImplementation(() => {
      current = makeManualExchangeRate();
      return Promise.resolve(ok(current));
    });
    const input = await screen.findByLabelText(t.form.label);
    fireEvent.change(input, { target: { value: '42,5' } });
    fireEvent.click(screen.getByRole('button', { name: t.form.submit }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put.mock.calls[0][1]).toEqual({ body: { rate: '42.5' } });
    await waitFor(() => expect(toastMessages()).toContain(t.form.saved));
    expect(
      await screen.findByRole('button', { name: t.cancel.button }),
    ).toBeInTheDocument();
  });

  it('disables both actions while setting a manual rate', async () => {
    renderPage(locale, makeManualExchangeRate());
    put.mockReturnValue(new Promise(() => undefined));
    const input = await screen.findByLabelText(t.form.label);
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: t.form.submit }));

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: t.cancel.button }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole('button', { name: new RegExp(t.form.submit) }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('disables setting a manual rate while cancelling it', async () => {
    renderPage(locale, makeManualExchangeRate());
    del.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(
      await screen.findByRole('button', { name: t.cancel.button }),
    );
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t.cancel.confirm,
      }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: t.form.submit }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole('button', { name: t.cancel.button }),
    ).toBeDisabled();
  });

  it('cancels the manual rate only after confirmation', async () => {
    renderPage(locale, makeManualExchangeRate());
    del.mockResolvedValue(ok(makeNbuExchangeRate()));
    fireEvent.click(
      await screen.findByRole('button', { name: t.cancel.button }),
    );
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.cancel.dismiss }),
    );
    expect(del).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: t.cancel.button }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t.cancel.confirm,
      }),
    );
    await waitFor(() => expect(del).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toastMessages()).toContain(t.cancel.done));
  });
});
