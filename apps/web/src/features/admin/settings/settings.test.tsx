import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { makeAdminMe, makeDemoMe } from '@/test/fixtures/admin/me';
import { makeAdminSettings } from '@/test/fixtures/admin/settings';
import { makePricingData } from '@/test/fixtures/pricing-data';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { AdminSettings } from './index';

vi.setConfig({ testTimeout: 15_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), PATCH: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const patch = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;

const settingsUrl = '/api/v1/admin/projects/settings';
const ok = (data: unknown) => ({ data, response: { status: 200 } });
const failure = (error: { status: number; body: unknown }) => ({
  error: error.body,
  response: { status: error.status },
});

const catalogs = { en, uk };
const texts = (locale: Locale) => {
  const catalog = catalogs[locale as 'en' | 'uk'];
  return { t: catalog.AdminSettings, form: catalog.Admin.form, catalog };
};

function renderPage(
  locale: Locale,
  me = makeAdminMe(),
  settings = makeAdminSettings(),
  pricing?: false,
) {
  get.mockImplementation((path: string) =>
    path === settingsUrl
      ? Promise.resolve(ok(settings))
      : path === '/api/v1/admin/auth/me'
        ? Promise.resolve(ok(me))
        : Promise.reject(new Error(`unexpected GET ${path}`)),
  );
  return renderWithProviders(
    <AdminSessionProvider>
      <AdminSettings />
    </AdminSessionProvider>,
    { locale, url: '/admin/settings', pricing },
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

describe.each(forEachLocale)('AdminSettings (%s)', (locale) => {
  const { t, form, catalog } = texts(locale);
  const saveName = new RegExp(`^${form.save}$`);

  it('shows the term and read-only limits, axe clean', async () => {
    const { container } = renderPage(locale);
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    expect(input).toHaveValue(30);
    expect(
      screen.getByRole('heading', { level: 1, name: t.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(t.limits.title)).toBeInTheDocument();
    const unit = locale === 'en' ? 'm²' : 'м²';
    expect(
      screen.getByText(new RegExp(`15.*500.*${unit}`)),
    ).toBeInTheDocument();
    expect(screen.getByText(/2[.,]2.*5/)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(new RegExp(t.limits.totalArea)),
    ).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('loads the limits itself when the pricing data is not in the store yet', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(makePricingData()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    renderPage(locale, makeAdminMe(), makeAdminSettings(), false);
    await screen.findByLabelText(new RegExp(t.validity.label));
    expect(await screen.findByText(t.limits.totalArea)).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('shows an error with a retry when the limits fail to load', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 500 }))
      .mockResolvedValue(
        new Response(JSON.stringify(makePricingData()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    renderPage(locale, makeAdminMe(), makeAdminSettings(), false);
    expect(await screen.findByText(t.limits.loadFailed)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: t.limits.retry }));

    expect(await screen.findByText(t.limits.totalArea)).toBeInTheDocument();
    expect(screen.queryByText(t.limits.loadFailed)).toBeNull();
    fetchSpy.mockRestore();
  });

  it.each(['0', '366', '1.5', ''])('rejects %j', async (bad) => {
    renderPage(locale);
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    fireEvent.change(input, { target: { value: bad } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    expect(await screen.findByText(t.validity.invalid)).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it('shows the server error under the field', async () => {
    renderPage(locale);
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(400, 'VALIDATION_FAILED', {
          fields: [{ path: 'calculationValidityDays', code: 'INVALID_VALUE' }],
        }),
      ),
    );
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      await screen.findByText(catalog.AdminErrors.field.INVALID_VALUE),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('saves the term with the revision', async () => {
    const settings = makeAdminSettings();
    renderPage(locale, makeAdminMe(), settings);
    patch.mockResolvedValue(
      ok(makeAdminSettings({ calculationValidityDays: 60 })),
    );
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    fireEvent.change(input, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    expect(patch.mock.calls[0][1]).toEqual({
      body: {
        calculationValidityDays: 60,
        leadRetentionDays: settings.leadRetentionDays,
        revision: settings.revision,
      },
    });
    await waitFor(() =>
      expect(toastMessages()).toContain(catalog.Admin.form.saved),
    );
  });

  it('shows the retention term and the last cleanup date', async () => {
    renderPage(locale);
    const input = await screen.findByLabelText(new RegExp(t.leads.label));
    expect(input).toHaveValue(90);
    expect(screen.getByText(t.leads.note)).toBeInTheDocument();
    expect(screen.getByText(/2026/, { selector: 'p' })).toBeInTheDocument();
  });

  it('says the cleanup has not run when there is no date', async () => {
    renderPage(
      locale,
      makeAdminMe(),
      makeAdminSettings({ lastRetentionRunAt: null }),
    );
    expect(await screen.findByText(t.leads.neverRun)).toBeInTheDocument();
  });

  it.each(['0', '366', ''])('rejects the retention term %j', async (bad) => {
    renderPage(locale);
    const input = await screen.findByLabelText(new RegExp(t.leads.label));
    fireEvent.change(input, { target: { value: bad } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    expect(await screen.findByText(t.leads.invalid)).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it('saves a longer retention term without a confirmation', async () => {
    const settings = makeAdminSettings();
    renderPage(locale, makeAdminMe(), settings);
    patch.mockResolvedValue(ok(makeAdminSettings({ leadRetentionDays: 120 })));
    const input = await screen.findByLabelText(new RegExp(t.leads.label));
    fireEvent.change(input, { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    expect(patch.mock.calls[0][1]).toEqual({
      body: {
        calculationValidityDays: settings.calculationValidityDays,
        leadRetentionDays: 120,
        revision: settings.revision,
      },
    });
  });

  it('asks to confirm a shorter retention term before saving', async () => {
    const settings = makeAdminSettings();
    renderPage(locale, makeAdminMe(), settings);
    patch.mockResolvedValue(ok(makeAdminSettings({ leadRetentionDays: 30 })));
    const input = await screen.findByLabelText(new RegExp(t.leads.label));
    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    const dialog = await screen.findByRole('dialog', {
      name: t.leads.decrease.title,
    });
    expect(patch).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.leads.decrease.confirm }),
    );
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    expect(patch.mock.calls[0][1]).toEqual({
      body: {
        calculationValidityDays: settings.calculationValidityDays,
        leadRetentionDays: 30,
        revision: settings.revision,
      },
    });
  });

  it('does not save when the shorter term is not confirmed', async () => {
    renderPage(locale);
    const input = await screen.findByLabelText(new RegExp(t.leads.label));
    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    const dialog = await screen.findByRole('dialog', {
      name: t.leads.decrease.title,
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.leads.decrease.cancel }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: t.leads.decrease.title }),
      ).toBeNull(),
    );
    expect(patch).not.toHaveBeenCalled();
    expect(input).toHaveValue(30);
  });

  it('disables the edit in demo mode with a reason', async () => {
    renderPage(locale, makeDemoMe());
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    await waitFor(() => expect(input).toBeDisabled());
    expect(screen.getByLabelText(new RegExp(t.leads.label))).toBeDisabled();
    const button = screen.getByRole('button', { name: t.validity.submit });
    expect(button).toHaveAccessibleDescription(
      catalog.Admin.demo.reason.settings,
    );
    fireEvent.click(button);
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByText(t.limits.title)).toBeInTheDocument();
  });

  it('shows the conflict banner on a stale revision', async () => {
    renderPage(locale);
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    const input = await screen.findByLabelText(new RegExp(t.validity.label));
    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    expect(
      await screen.findByRole('button', {
        name: catalog.Admin.form.conflict.accept,
      }),
    ).toBeInTheDocument();
  });

  it('compares the retention term with the latest values after a conflict', async () => {
    renderPage(locale);
    const validity = await screen.findByLabelText(new RegExp(t.validity.label));
    const latest = makeAdminSettings({
      leadRetentionDays: 30,
      revision: 'latest-revision',
    });
    get.mockImplementation((path: string) =>
      path === settingsUrl
        ? Promise.resolve(ok(latest))
        : Promise.resolve(ok(makeAdminMe())),
    );
    patch.mockResolvedValueOnce(failure(adminErrors.staleRevision()));
    fireEvent.change(validity, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: catalog.Admin.form.conflict.accept,
      }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText(new RegExp(t.leads.label))).toHaveValue(30),
    );

    patch.mockResolvedValue(ok(makeAdminSettings({ leadRetentionDays: 60 })));
    fireEvent.change(screen.getByLabelText(new RegExp(t.leads.label)), {
      target: { value: '60' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByRole('dialog', { name: t.leads.decrease.title }),
    ).toBeNull();
  });

  it('shows a load failure with retry', async () => {
    get.mockImplementation((path: string) =>
      path === '/api/v1/admin/auth/me'
        ? Promise.resolve(ok(makeAdminMe()))
        : Promise.resolve(failure(makeAdminFailure(500, 'INTERNAL'))),
    );
    renderWithProviders(
      <AdminSessionProvider>
        <AdminSettings />
      </AdminSessionProvider>,
      { locale, url: '/admin/settings' },
    );
    expect(await screen.findByText(t.loadFailed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.retry })).toBeInTheDocument();
  });
});
