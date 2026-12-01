import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminRoomTypes } from '@/test/fixtures/admin/catalog';
import { adminErrors } from '@/test/fixtures/admin/errors';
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
const put = vi.mocked(api.PUT) as unknown as ReturnType<typeof vi.fn>;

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

  const picker = catalogs[lang].AdminStyles.picker;
  const stale = () => {
    const failure = adminErrors.staleRevision();
    return { error: failure.body, response: { status: failure.status } };
  };
  const renderEditor = (style: ReturnType<typeof makeAdminStyle>) =>
    renderWithProviders(
      <AdminSessionProvider>
        <StyleForm styleId={style.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/styles/${style.id}` },
    );
  const clearFirstCell = async (style: ReturnType<typeof makeAdminStyle>) => {
    const floor = style.pairs[0].categoryName[lang];
    const [cell] = await screen.findAllByRole('button', {
      name: new RegExp(`${floor}:`),
    });
    fireEvent.click(cell);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      await within(dialog).findByRole('button', { name: picker.clear }),
    );
  };
  const rename = async (value: string) => {
    fireEvent.change(await screen.findByLabelText(label(t.name, 'en')), {
      target: { value },
    });
    fireEvent.click(screen.getByRole('button', { name: form.save }));
  };
  const patchedRevision = () => patch.mock.lastCall?.[1].body.revision;

  it('saves the form with the revision a matrix save produced', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    put.mockResolvedValue(ok(makeAdminStyle({ revision: 'after-matrix' })));
    patch.mockResolvedValue(ok(style));
    renderEditor(style);
    await clearFirstCell(style);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await rename('Modern Plus');
    await waitFor(() => expect(patchedRevision()).toBe('after-matrix'));
  });

  it('saves with the latest revision after a conflict that followed a matrix save', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    put.mockResolvedValue(ok(makeAdminStyle({ revision: 'after-matrix' })));
    patch.mockResolvedValueOnce(stale()).mockResolvedValue(ok(style));
    renderEditor(style);
    await clearFirstCell(style);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    mockGets(makeAdminStyle({ revision: 'latest' }));
    await rename('Modern Plus');
    fireEvent.click(
      await screen.findByRole('button', { name: form.conflict.accept }),
    );
    await rename('Modern Plus');
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(patchedRevision()).toBe('latest');
  });

  it('takes the latest revision after a stale matrix save when the form is clean', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    put.mockResolvedValueOnce(stale()).mockResolvedValue(ok(style));
    renderEditor(style);
    await screen.findByLabelText(label(t.name, 'en'));
    mockGets(makeAdminStyle({ revision: 'latest' }));
    await clearFirstCell(style);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(
      await within(dialog).findByRole('button', { name: picker.clear }),
    );
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.lastCall?.[1].body.revision).toBe('latest');
    expect(
      screen.queryByRole('button', { name: form.conflict.accept }),
    ).not.toBeInTheDocument();
  });

  it('shows the conflict after a stale matrix save when the form has unsaved changes', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    put.mockResolvedValue(stale());
    renderEditor(style);
    fireEvent.change(await screen.findByLabelText(label(t.name, 'en')), {
      target: { value: 'Modern Plus' },
    });
    mockGets(makeAdminStyle({ revision: 'latest' }));
    await clearFirstCell(style);
    expect(
      await screen.findByRole('button', { name: form.conflict.accept }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(label(t.name, 'en'))).toHaveValue(
      'Modern Plus',
    );
  });

  it('retries a stale matrix save with the latest revision while the form has unsaved changes', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    put.mockResolvedValueOnce(stale()).mockResolvedValue(ok(style));
    renderEditor(style);
    fireEvent.change(await screen.findByLabelText(label(t.name, 'en')), {
      target: { value: 'Modern Plus' },
    });
    mockGets(makeAdminStyle({ revision: 'latest' }));
    await clearFirstCell(style);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(
      await within(dialog).findByRole('button', { name: picker.clear }),
    );
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.lastCall?.[1].body.revision).toBe('latest');
  });

  it('locks the matrix while the form is saving', async () => {
    const style = makeAdminStyle();
    mockGets(style);
    let finish: (value: unknown) => void = () => {};
    patch.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderEditor(style);
    await rename('Modern Plus');
    const floor = style.pairs[0].categoryName[lang];
    const [cell] = await screen.findAllByRole('button', {
      name: new RegExp(`${floor}:`),
    });
    await waitFor(() => expect(cell).toBeDisabled());
    finish(ok(style));
    await waitFor(() => expect(cell).toBeEnabled());
  });
});
