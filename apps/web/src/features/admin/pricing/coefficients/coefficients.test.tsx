import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/request-error';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import {
  type AdminCoefficient,
  makeAdminCoefficient,
  makeAdminCoefficients,
} from '@/test/fixtures/admin/coefficients';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { adminUuid } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import {
  type CoefficientValues,
  emptyValues,
  validate,
} from './coefficient-values';
import { CoefficientForm, CoefficientList } from './index';

vi.setConfig({ testTimeout: 15_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn(), DELETE: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const patch = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const listUrl = '/api/v1/admin/pricing/coefficients';
const itemUrl = '/api/v1/admin/pricing/coefficients/{id}';
const authMeUrl = '/api/v1/admin/auth/me';

const ok = (data: unknown) => ({ data, response: { status: 200 } });
const failure = (error: { status: number; body: unknown }) => ({
  error: error.body,
  response: { status: error.status },
});

function mockList(items: AdminCoefficient[] = makeAdminCoefficients().items) {
  get.mockImplementation((path: string) =>
    path === listUrl
      ? Promise.resolve(ok({ items }))
      : path === authMeUrl
        ? Promise.resolve(ok(makeAdminMe()))
        : Promise.reject(new Error(`unexpected GET ${path}`)),
  );
}

const texts = (locale: Locale) => {
  const catalog = catalogs[locale as 'en' | 'uk'];
  return {
    t: catalog.AdminCoefficients,
    form: catalog.Admin.form,
    fields: catalog.Admin.fields,
    errors: catalog.AdminErrors,
  };
};

const [labor, putty, , heated, unused] = makeAdminCoefficients().items;

const toastMessages = () =>
  useToasts.getState().items.map((item) => item.message);

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
});

describe.each(forEachLocale)('CoefficientList (%s)', (locale) => {
  const { t } = texts(locale);
  const lang = locale as 'en' | 'uk';
  const renderList = () => {
    mockList();
    return renderWithProviders(<CoefficientList />, {
      locale,
      url: '/admin/pricing/coefficients',
    });
  };

  it('lists coefficients with keys and groups, axe clean', async () => {
    const { container } = renderList();
    expect(
      await screen.findByRole('link', { name: labor.name[lang] }),
    ).toBeInTheDocument();
    expect(screen.getByText(labor.key)).toBeInTheDocument();
    expect(screen.getAllByText(t.groups.ENGINEERING).length).toBeGreaterThan(1);
    expect(screen.getByRole('link', { name: t.add })).toHaveAttribute(
      'href',
      `/${locale}/admin/pricing/coefficients/new`,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('searches by key and over both language names', async () => {
    renderList();
    await screen.findByRole('link', { name: labor.name[lang] });
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'шпаклівки' },
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('link', { name: labor.name[lang] }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('link', { name: putty.name[lang] }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'unused_extra' },
    });
    expect(
      await screen.findByRole('link', { name: unused.name[lang] }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: putty.name[lang] }),
    ).not.toBeInTheDocument();
  });

  it('filters by group on the server and keeps it in the URL', async () => {
    const { location } = renderList();
    await screen.findByRole('link', { name: labor.name[lang] });
    fireEvent.change(screen.getByLabelText(t.groupFilter), {
      target: { value: 'ENGINEERING' },
    });
    await waitFor(() =>
      expect(get).toHaveBeenCalledWith(listUrl, {
        params: { query: { group: 'ENGINEERING' } },
      }),
    );
    expect(location().search).toContain('group=ENGINEERING');
  });

  it('opens the coefficient on row click', async () => {
    const { router } = renderList();
    const row = (
      await screen.findByRole('link', { name: labor.name[lang] })
    ).closest('tr') as HTMLElement;
    fireEvent.click(row.querySelectorAll('td')[1]);
    expect(router.push).toHaveBeenCalledWith(
      expect.stringContaining(`/admin/pricing/coefficients/${labor.id}`),
    );
  });
});

describe.each(forEachLocale)('CoefficientForm (%s)', (locale) => {
  const { t, form, errors, fields } = texts(locale);
  const lang = locale as 'en' | 'uk';
  const saveName = new RegExp(`^${form.save}$`);
  const label = (base: string, language: 'en' | 'uk') =>
    `${base} (${fields.languages[language]})`;
  const inUseRule = lang === 'en' ? 'Laminate laying' : 'Укладання ламінату';
  const inUseOption = lang === 'en' ? 'Heated floor' : 'Тепла підлога';

  function renderEdit(coefficient: AdminCoefficient) {
    mockList([coefficient]);
    return renderWithProviders(
      <AdminSessionProvider>
        <CoefficientForm coefficientId={coefficient.id} />
      </AdminSessionProvider>,
      {
        locale,
        url: `/admin/pricing/coefficients/${coefficient.id}`,
      },
    );
  }

  const confirmDelete = async () => {
    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const confirm = await screen.findByRole('dialog');
    fireEvent.click(
      within(confirm).getByRole('button', { name: t.delete.confirm }),
    );
  };

  it('validates a new coefficient and then creates it', async () => {
    mockList();
    post.mockResolvedValue(ok(makeAdminCoefficient({ id: adminUuid(777) })));
    const { router, container } = renderWithProviders(
      <AdminSessionProvider>
        <CoefficientForm />
      </AdminSessionProvider>,
      { locale, url: '/admin/pricing/coefficients/new' },
    );
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.change(screen.getByLabelText(t.form.key), {
      target: { value: 'Bad Key' },
    });
    fireEvent.change(screen.getByLabelText(t.form.value), {
      target: { value: '1.00001' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      await screen.findByText(errors.field.INVALID_FORMAT),
    ).toBeInTheDocument();
    expect(screen.getAllByText(errors.field.INVALID_TYPE)).toHaveLength(2);
    expect(screen.getByText(errors.field.NOT_MULTIPLE_OF)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(t.form.key), {
      target: { value: 'tile_waste' },
    });
    fireEvent.change(screen.getByLabelText(label(t.form.name, 'en')), {
      target: { value: 'Tile waste' },
    });
    fireEvent.change(screen.getByLabelText(label(t.form.name, 'uk')), {
      target: { value: 'Відходи плитки' },
    });
    fireEvent.change(screen.getByLabelText(label(t.form.unit, 'en')), {
      target: { value: '%' },
    });
    fireEvent.change(screen.getByLabelText(label(t.form.unit, 'uk')), {
      target: { value: '%' },
    });
    fireEvent.change(screen.getByLabelText(t.form.value), {
      target: { value: '7.5' },
    });
    fireEvent.change(screen.getByLabelText(t.form.group), {
      target: { value: 'LABOR' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(listUrl, {
        body: {
          key: 'tile_waste',
          name: { en: 'Tile waste', uk: 'Відходи плитки' },
          value: 7.5,
          unit: { en: '%', uk: '%' },
          group: 'LABOR',
        },
      }),
    );
    await waitFor(() => expect(toastMessages()).toContain(form.savedCost));
    expect(router.push).toHaveBeenCalled();
  });

  it('shows the used-in lists with links to rules, axe clean', async () => {
    const { container } = renderEdit(putty);
    expect(await screen.findByLabelText(t.form.value)).toHaveValue(2);
    const ruleLink = screen.getByRole('link', {
      name: putty.usedBy[0].ruleName[lang],
    });
    expect(ruleLink).toHaveAttribute(
      'href',
      `/${locale}/admin/pricing/rules/${putty.usedBy[0].ruleId}`,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('lists options that use the coefficient', async () => {
    renderEdit(heated);
    await screen.findByLabelText(t.form.value);
    expect(
      screen.getByText(heated.usedByOptions[0].optionName[lang]),
    ).toBeInTheDocument();
    expect(screen.getByText(t.usedIn.options)).toBeInTheDocument();
  });

  it('says so when the coefficient is not used', async () => {
    renderEdit(unused);
    await screen.findByLabelText(t.form.value);
    expect(screen.getByText(t.usedIn.none)).toBeInTheDocument();
    expect(screen.getByLabelText(t.form.key)).not.toHaveAttribute('readonly');
  });

  it('locks the key of a used coefficient', async () => {
    renderEdit(labor);
    const key = await screen.findByLabelText(t.form.key);
    expect(key).toHaveAttribute('readonly');
    expect(screen.getByText(t.form.keyLocked)).toBeInTheDocument();
  });

  it('sends the key only when it changed, with the revision', async () => {
    patch.mockResolvedValue(ok({ ...unused, key: 'renamed_extra' }));
    renderEdit(unused);
    fireEvent.change(await screen.findByLabelText(t.form.key), {
      target: { value: 'renamed_extra' },
    });
    fireEvent.change(screen.getByLabelText(t.form.value), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: unused.id } },
        body: {
          name: unused.name,
          value: 3,
          unit: unused.unit,
          group: unused.group,
          key: 'renamed_extra',
          revision: unused.revision,
        },
      }),
    );
    await waitFor(() => expect(toastMessages()).toContain(form.savedCost));
  });

  it('omits the key when only the value changed', async () => {
    patch.mockResolvedValue(ok({ ...labor, value: 15 }));
    renderEdit(labor);
    fireEvent.change(await screen.findByLabelText(t.form.value), {
      target: { value: '15' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body).not.toHaveProperty('key');
    expect(patch.mock.calls[0][1].body.value).toBe(15);
  });

  it('blocks deleting a used coefficient with the dependency list and no request', async () => {
    renderEdit(putty);
    await screen.findByLabelText(t.form.value);
    fireEvent.click(screen.getByRole('button', { name: form.delete }));

    const dialog = await screen.findByRole('dialog', { name: t.inUse.title });
    for (const rule of putty.usedBy) {
      expect(
        within(dialog).getByText(
          t.inUse.rule.replace('{name}', rule.ruleName[lang]),
        ),
      ).toBeInTheDocument();
    }
    expect(await axe(dialog)).toHaveNoViolations();
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.inUse.understood }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: t.inUse.title }),
      ).not.toBeInTheDocument(),
    );
  });

  it('deletes an unused coefficient and goes to the list', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const { router } = renderEdit(unused);
    await screen.findByLabelText(t.form.value);
    await confirmDelete();

    await waitFor(() =>
      expect(del).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: unused.id } },
      }),
    );
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        `/${locale}/admin/pricing/coefficients`,
      ),
    );
  });

  it('lists the server dependencies when deletion answers 409 in use', async () => {
    del.mockResolvedValue(failure(adminErrors.coefficientInUse()));
    renderEdit(unused);
    await screen.findByLabelText(t.form.value);
    await confirmDelete();

    const dialog = await screen.findByRole('dialog', { name: t.inUse.title });
    expect(
      within(dialog).getByText(t.inUse.rule.replace('{name}', inUseRule)),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(t.inUse.option.replace('{name}', inUseOption)),
    ).toBeInTheDocument();
  });

  it('lists dependencies when a key change answers 409 in use', async () => {
    patch.mockResolvedValue(failure(adminErrors.coefficientInUse()));
    renderEdit(unused);
    fireEvent.change(await screen.findByLabelText(t.form.key), {
      target: { value: 'renamed_extra' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    const dialog = await screen.findByRole('dialog', { name: t.inUse.title });
    expect(
      within(dialog).getByText(t.inUse.rule.replace('{name}', inUseRule)),
    ).toBeInTheDocument();
  });

  it('shows the conflict banner on a stale revision', async () => {
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    renderEdit(labor);
    fireEvent.change(await screen.findByLabelText(t.form.value), {
      target: { value: '15' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      await screen.findByRole('button', { name: form.conflict.accept }),
    ).toBeInTheDocument();
  });

  it('shows a not-found state for an unknown coefficient', async () => {
    mockList();
    renderWithProviders(
      <AdminSessionProvider>
        <CoefficientForm coefficientId={adminUuid(999)} />
      </AdminSessionProvider>,
      { locale, url: `/admin/pricing/coefficients/${adminUuid(999)}` },
    );
    expect(await screen.findByText(t.form.notFoundText)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.form.back })).toBeInTheDocument();
  });

  it('renders the page title as the h1', async () => {
    renderEdit(labor);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: t.editTitle.replace('{name}', labor.name[lang]),
      }),
    ).toBeInTheDocument();
  });
});

describe('coefficient value validation', () => {
  const base = {
    ...emptyValues,
    key: 'tile_waste',
    name: { en: 'Tile', uk: 'Плитка' },
  };
  const outcome = (patch: Partial<CoefficientValues>) => {
    try {
      return validate({ ...base, ...patch }, false);
    } catch (failure) {
      const { fields } = (failure as ApiRequestError).apiError as {
        fields?: { path: string; code: string }[];
      };
      return fields?.map((field) => `${field.path}:${field.code}`);
    }
  };

  it('accepts large values with four decimals', () => {
    expect(outcome({ value: '9559087.8996' })).toBe(9559087.8996);
    expect(outcome({ value: '99999999.9999' })).toBe(99999999.9999);
    expect(outcome({ value: '7,5' })).toBe(7.5);
  });

  it('ignores trailing zeros after the fourth decimal', () => {
    expect(outcome({ value: '2.50000' })).toBe(2.5);
    expect(outcome({ value: '1.00000' })).toBe(1);
    expect(outcome({ value: '3,120000' })).toBe(3.12);
    expect(outcome({ value: '1.234500' })).toBe(1.2345);
  });

  it('rejects too many decimals, negatives and out of range values', () => {
    expect(outcome({ value: '1.23456' })).toEqual(['value:NOT_MULTIPLE_OF']);
    expect(outcome({ value: '-1' })).toEqual(['value:TOO_SMALL']);
    expect(outcome({ value: '100000000' })).toEqual(['value:TOO_BIG']);
    expect(outcome({ value: '' })).toEqual(['value:INVALID_TYPE']);
    expect(outcome({ value: 'abc' })).toEqual(['value:INVALID_TYPE']);
  });

  it('uses the type error for an empty name', () => {
    expect(outcome({ name: { en: '', uk: 'x' }, value: '1' })).toEqual([
      'name.en:INVALID_TYPE',
    ]);
  });
});
