import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminLeads } from '@/test/fixtures/admin/leads';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { LeadList } from './LeadList';

vi.setConfig({ testTimeout: 15_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };

type Mode = 'ok' | 'empty' | 'error';

function mockApi(mode: Mode = 'ok') {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/admin/auth/me') {
      return Promise.resolve({
        data: makeAdminMe(),
        response: { status: 200 },
      });
    }
    if (mode === 'error') {
      return Promise.resolve({
        error: { error: { code: 'INTERNAL' } },
        response: { status: 500 },
      });
    }
    const data =
      mode === 'empty'
        ? { items: [], page: 1, pageSize: 20, total: 0 }
        : { ...makeAdminLeads(), total: 45 };
    return Promise.resolve({ data, response: { status: 200 } });
  });
}

const leadQueries = () =>
  get.mock.calls
    .filter(([path]) => path === '/api/v1/admin/leads')
    .map(([, options]) => options.params.query);

function setup(locale: Locale, url = '/admin/leads') {
  const view = renderWithProviders(
    <AdminSessionProvider>
      <LeadList />
    </AdminSessionProvider>,
    { locale, url },
  );
  const catalog = catalogs[locale as 'en' | 'uk'];
  return { ...view, t: catalog.AdminLeads.list, status: catalog.Admin.status };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('LeadList (%s)', (locale) => {
  it('lists the newest leads first with number, name, phone, total and status', async () => {
    mockApi();
    const { container, t, status } = setup(locale);

    const first = await screen.findByRole('link', {
      name: t.number.replace('{number}', '1042'),
    });
    expect(first).toHaveAttribute(
      'href',
      `/${locale}/admin/leads/${adminIds.leads.new}`,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.title,
    );
    const numbers = screen
      .getAllByRole('link', { name: /(1042|1041|1040|1039|1038)/ })
      .map((link) => link.textContent);
    expect(numbers.map((text) => text?.replace(/\D/g, ''))).toEqual([
      '1042',
      '1041',
      '1040',
      '1039',
      '1038',
    ]);
    expect(screen.getAllByText('Test Client').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+380 00 000 00 01').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/12[\s,. ]?500/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(status.NEW).length).toBeGreaterThan(0);
    expect(screen.getAllByText(status.IN_PROGRESS).length).toBeGreaterThan(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows masked contacts as the server returns them', async () => {
    mockApi();
    setup(locale);

    expect((await screen.findAllByText('T•••')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('+380•••01').length).toBeGreaterThan(0);
  });

  it('opens the lead on row click', async () => {
    mockApi();
    const { router, t } = setup(locale);
    const link = await screen.findByRole('link', {
      name: t.number.replace('{number}', '1042'),
    });
    fireEvent.click(link.closest('tr') ?? (link.parentElement as HTMLElement));
    expect(router.push).toHaveBeenCalledWith(
      `/${locale}/admin/leads/${adminIds.leads.new}`,
    );
  });

  it('sends the search after the debounce and resets the page', async () => {
    mockApi();
    const { location } = setup(locale, '/admin/leads?page=2');
    await screen.findByRole('searchbox');
    vi.useFakeTimers();
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: '1042' },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();
    expect(location().search).toBe('?q=1042');
    await waitFor(() =>
      expect(leadQueries()).toContainEqual({
        q: '1042',
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it('sends the status filter', async () => {
    mockApi();
    const { location, t, status } = setup(locale);
    await screen.findByRole('link', {
      name: t.number.replace('{number}', '1042'),
    });

    fireEvent.change(screen.getByLabelText(t.filters.status), {
      target: { value: 'NEW' },
    });

    expect(location().search).toBe('?status=NEW');
    await waitFor(() =>
      expect(leadQueries()).toContainEqual({
        status: 'NEW',
        page: 1,
        pageSize: 20,
      }),
    );
    expect(
      within(screen.getByLabelText(t.filters.status)).getByRole('option', {
        name: status.SPAM,
      }),
    ).toBeInTheDocument();
  });

  it('paginates through the URL', async () => {
    mockApi();
    const { location, t } = setup(locale);
    await screen.findByRole('link', {
      name: t.number.replace('{number}', '1042'),
    });
    fireEvent.click(screen.getByRole('button', { name: /3$/ }));
    expect(location().search).toContain('page=3');
    await waitFor(() =>
      expect(leadQueries()).toContainEqual({ page: 3, pageSize: 20 }),
    );
  });

  it('shows the empty state', async () => {
    mockApi('empty');
    const { t } = setup(locale);
    expect(await screen.findByText(t.empty.title)).toBeInTheDocument();
    expect(screen.getByText(t.empty.text)).toBeInTheDocument();
  });

  it('shows the error and retries', async () => {
    mockApi('error');
    const { t } = setup(locale);
    const retry = await screen.findByRole('button', {
      name: catalogs[locale as 'en' | 'uk'].Admin.list.retry,
    });
    const before = leadQueries().length;
    mockApi();
    fireEvent.click(retry);
    await waitFor(() => expect(leadQueries().length).toBeGreaterThan(before));
    expect(
      await screen.findByRole('link', {
        name: t.number.replace('{number}', '1042'),
      }),
    ).toBeInTheDocument();
  });
});
