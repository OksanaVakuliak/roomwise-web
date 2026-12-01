import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminRoomTypes } from '@/test/fixtures/admin/catalog';
import { adminIds, adminUuid } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import { makeAdminStyle } from '@/test/fixtures/admin/styles';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { StyleForm } from './StyleForm';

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
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const patch = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const ok = (data: unknown) => ({ data, response: { status: 200 } });

function mockGets(style?: ReturnType<typeof makeAdminStyle>) {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/admin/styles/{id}' && style) {
      return Promise.resolve(ok(style));
    }
    if (path === '/api/v1/admin/room-types') {
      return Promise.resolve(ok(makeAdminRoomTypes()));
    }
    return Promise.resolve(ok(makeAdminMe()));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  setViewport(1280);
});

describe.each(forEachLocale)('StyleForm (%s)', (locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminStyles.form;
  const fields = catalogs[lang].Admin.fields;
  const form = catalogs[lang].Admin.form;
  const label = (text: string, language: 'en' | 'uk') =>
    `${text} (${fields.languages[language]})`;

  it('creates a style from the bilingual fields and opens it for editing', async () => {
    mockGets();
    post.mockResolvedValue(ok(makeAdminStyle({ id: adminUuid(900) })));
    const { router } = renderWithProviders(
      <AdminSessionProvider>
        <StyleForm />
      </AdminSessionProvider>,
      { locale, url: '/admin/styles/new' },
    );
    fireEvent.change(await screen.findByLabelText(label(t.name, 'en')), {
      target: { value: 'Scandi' },
    });
    fireEvent.change(screen.getByLabelText(label(t.name, 'uk')), {
      target: { value: 'Скандинавський' },
    });
    fireEvent.change(screen.getByLabelText(label(t.description, 'en')), {
      target: { value: 'Light and calm.' },
    });
    fireEvent.change(screen.getByLabelText(label(t.description, 'uk')), {
      target: { value: 'Світлий і спокійний.' },
    });
    fireEvent.click(screen.getByRole('button', { name: form.save }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/admin/styles', {
        body: {
          name: { en: 'Scandi', uk: 'Скандинавський' },
          description: { en: 'Light and calm.', uk: 'Світлий і спокійний.' },
        },
      }),
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });

  it('shows the style with its materials matrix, axe clean', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    const { container } = renderWithProviders(
      <AdminSessionProvider>
        <StyleForm styleId={style.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/styles/${style.id}` },
    );
    expect(await screen.findByLabelText(label(t.name, 'uk'))).toHaveValue(
      style.name.uk,
    );
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('updates the style with the revision', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    patch.mockResolvedValue(ok(style));
    renderWithProviders(
      <AdminSessionProvider>
        <StyleForm styleId={style.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/styles/${style.id}` },
    );
    fireEvent.change(await screen.findByLabelText(label(t.name, 'en')), {
      target: { value: 'Modern Plus' },
    });
    fireEvent.click(screen.getByRole('button', { name: form.save }));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/api/v1/admin/styles/{id}', {
        params: { path: { id: style.id } },
        body: {
          name: { en: 'Modern Plus', uk: style.name.uk },
          description: style.description,
          imageId: adminIds.images.style,
          revision: style.revision,
        },
      }),
    );
  });
});
