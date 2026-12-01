import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminRoomTypes } from '@/test/fixtures/admin/catalog';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  type AdminStylesResponse,
  makeAdminStyles,
} from '@/test/fixtures/admin/styles';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { StyleList } from './StyleList';

vi.setConfig({ testTimeout: 30_000 });

vi.mock('@/lib/api/client', () => ({
  api: {
    GET: vi.fn(),
    POST: vi.fn(),
    PATCH: vi.fn(),
    PUT: vi.fn(),
    DELETE: vi.fn(),
  },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const put = vi.mocked(api.PUT) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const ok = (data: unknown) => ({ data, response: { status: 200 } });

function mockGets(styles: AdminStylesResponse = makeAdminStyles()) {
  get.mockImplementation((path: string) => {
    switch (path) {
      case '/api/v1/admin/styles':
        return Promise.resolve(ok(styles));
      case '/api/v1/admin/room-types':
        return Promise.resolve(ok(makeAdminRoomTypes()));
      case '/api/v1/admin/auth/me':
        return Promise.resolve(ok(makeAdminMe()));
      default:
        return Promise.reject(new Error(`unexpected GET ${path}`));
    }
  });
}

const totalPairs = makeAdminRoomTypes().items.reduce(
  (sum, roomType) => sum + roomType.categories.length,
  0,
);
const percent = (unfilled: number) =>
  Math.floor(((totalPairs - unfilled) / totalPairs) * 100);

const counts = {
  en: { unfilled: '1 pair not set', unavailable: '1 unavailable product' },
  uk: { unfilled: '1 пара не задана', unavailable: '1 недоступний товар' },
};

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('StyleList (%s)', (locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminStyles;
  const message = (template: string, values: Record<string, string | number>) =>
    Object.entries(values).reduce(
      (text, [key, value]) => text.replace(`{${key}}`, String(value)),
      template,
    );

  const renderList = (styles?: AdminStylesResponse) => {
    mockGets(styles);
    return renderWithProviders(
      <AdminSessionProvider>
        <StyleList />
      </AdminSessionProvider>,
      { locale, url: '/admin/styles' },
    );
  };
  const rowOf = (name: string) =>
    screen.getByRole('link', { name }).closest('li') as HTMLElement;
  const modern = makeAdminStyles().items[0];

  it('lists styles with links, status and the add action, axe clean', async () => {
    const { container } = renderList();
    await screen.findByRole('link', { name: modern.name[lang] });
    expect(
      screen.getByRole('link', { name: modern.name[lang] }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(`/admin/styles/${modern.id}`),
    );
    expect(screen.getByRole('link', { name: t.add })).toHaveAttribute(
      'href',
      expect.stringContaining('/admin/styles/new'),
    );
    expect(
      within(rowOf(modern.name[lang])).getByText(
        catalogs[lang].Admin.status.PUBLISHED,
      ),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the fill percentage and the not set count', async () => {
    renderList();
    await screen.findByRole('link', { name: modern.name[lang] });
    const row = within(rowOf(modern.name[lang]));
    expect(
      row.getByText(message(t.list.fill, { percent: percent(1) })),
    ).toBeInTheDocument();
    expect(row.getByText(counts[lang].unfilled)).toBeInTheDocument();
  });

  it('shows a complete state when every pair is set', async () => {
    renderList();
    await screen.findByRole('link', { name: modern.name[lang] });
    const row = within(rowOf(makeAdminStyles().items[1].name[lang]));
    expect(
      row.getByText(message(t.list.fill, { percent: 100 })),
    ).toBeInTheDocument();
    expect(row.getByText(t.list.complete)).toBeInTheDocument();
  });

  it('warns about unavailable products only on affected styles', async () => {
    renderList();
    await screen.findByRole('link', { name: modern.name[lang] });
    expect(
      within(rowOf(modern.name[lang])).getByText(counts[lang].unavailable),
    ).toBeInTheDocument();
    expect(screen.getAllByText(counts[lang].unavailable)).toHaveLength(1);
  });

  it('shows the empty state with the add action', async () => {
    renderList({ items: [] });
    await screen.findByText(t.empty.title);
    expect(screen.getAllByRole('link', { name: t.add }).length).toBeGreaterThan(
      0,
    );
  });

  it('sends the new order when a style is moved with the keyboard controls', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    renderList();
    await screen.findByRole('link', { name: modern.name[lang] });

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.list.moveDown, { name: modern.name[lang] }),
      }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][0]).toBe('/api/v1/admin/styles/order');
    const ids = (put.mock.calls[0][1] as { body: { styleIds: string[] } }).body
      .styleIds;
    expect(ids).toEqual([
      adminIds.styles.classic,
      adminIds.styles.modern,
      adminIds.styles.draft,
    ]);
  });
});
