import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryForm } from '@/features/admin/catalog/categories';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import {
  makeAdminCategories,
  makeAdminMaterialTypes,
} from '@/test/fixtures/admin/catalog';
import { makeAdminCoefficients } from '@/test/fixtures/admin/coefficients';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds, adminUuid } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  type AdminRule,
  makeAdminRule,
  makeAdminRules,
} from '@/test/fixtures/admin/rules';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { RuleForm, RuleList } from './index';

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
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const rulesUrl = '/api/v1/admin/pricing/rules';
const itemUrl = '/api/v1/admin/pricing/rules/{id}';
const orderUrl = '/api/v1/admin/pricing/rules/order';
const validateUrl = '/api/v1/admin/pricing/formulas/validate';

const ok = (data: unknown) => ({ data, response: { status: 200 } });
const failure = (error: { status: number; body: unknown }) => ({
  error: error.body,
  response: { status: error.status },
});

function mockGets(items: AdminRule[] = makeAdminRules().items) {
  const response = { ...makeAdminRules(), items };
  get.mockImplementation((path: string) => {
    switch (path) {
      case rulesUrl:
        return Promise.resolve(ok(response));
      case '/api/v1/admin/categories':
        return Promise.resolve(ok(makeAdminCategories()));
      case '/api/v1/admin/material-types':
        return Promise.resolve(ok(makeAdminMaterialTypes()));
      case '/api/v1/admin/pricing/coefficients':
        return Promise.resolve(ok(makeAdminCoefficients()));
      case '/api/v1/admin/auth/me':
        return Promise.resolve(ok(makeAdminMe()));
      default:
        return Promise.reject(new Error(`unexpected GET ${path}`));
    }
  });
}

const validResponse = ok({ valid: true, coefficientKeys: [], errors: [] });

const texts = (locale: Locale) => {
  const catalog = catalogs[locale as 'en' | 'uk'];
  return {
    t: catalog.AdminRules,
    formula: catalog.AdminFormula,
    form: catalog.Admin.form,
    fields: catalog.Admin.fields,
  };
};

const toastMessages = () =>
  useToasts.getState().items.map((item) => item.message);

const category = makeAdminCategories().items[0];

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
});

describe.each(forEachLocale)('RuleList (%s)', (locale) => {
  const { t } = texts(locale);
  const lang = locale as 'en' | 'uk';
  const renderList = () => {
    mockGets();
    return renderWithProviders(
      <AdminSessionProvider>
        <RuleList />
      </AdminSessionProvider>,
      { locale, url: '/admin/pricing/rules' },
    );
  };
  const renderEmptyList = () => {
    mockGets([]);
    return renderWithProviders(
      <AdminSessionProvider>
        <RuleList />
      </AdminSessionProvider>,
      { locale, url: '/admin/pricing/rules' },
    );
  };
  const group = (name: string) =>
    screen.getByRole('region', { name }) as HTMLElement;

  it('groups rules by level, separates base components, axe clean', async () => {
    const { container } = renderList();
    const rule = (id: string) =>
      makeAdminRules().items.find((item) => item.id === id) as AdminRule;

    await screen.findByRole('link', {
      name: rule(adminIds.rules.objectBase).name[lang],
    });
    expect(
      within(group(t.groups.base)).getByText(
        rule(adminIds.rules.objectBase).name[lang],
      ),
    ).toBeInTheDocument();
    expect(
      within(group(t.groups.surface)).getByText(
        rule(adminIds.rules.surfaceWalls).name[lang],
      ),
    ).toBeInTheDocument();
    const categoryGroup = group(t.groups.category);
    expect(
      within(categoryGroup).getByText(
        rule(adminIds.rules.categoryLaminate).name[lang],
      ),
    ).toBeInTheDocument();
    expect(
      within(group(t.groups.materialType)).getByText(
        rule(adminIds.rules.materialTile).name[lang],
      ),
    ).toBeInTheDocument();
    expect(
      within(group(t.groups.object)).getByText(t.list.groupEmpty),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('marks orphaned rules', async () => {
    renderList();
    const orphan = makeAdminRules().items.find(
      (item) => item.id === adminIds.rules.orphan,
    ) as AdminRule;
    await screen.findByRole('link', { name: orphan.name[lang] });
    const row = screen
      .getByRole('link', { name: orphan.name[lang] })
      .closest('li') as HTMLElement;
    expect(within(row).getByText(t.list.orphaned)).toBeInTheDocument();
    expect(screen.getAllByText(t.list.orphaned)).toHaveLength(1);
  });

  it('warns about categories without an applicable rule', async () => {
    renderList();
    await screen.findByText(t.missing.title);
    const expected = makeAdminRules().categoriesWithoutRule;
    expect(expected.length).toBeGreaterThan(0);
    for (const item of expected) {
      expect(
        screen.getByRole('link', { name: item.name[lang] }),
      ).toHaveAttribute(
        'href',
        expect.stringContaining(`/admin/catalog/categories/${item.id}`),
      );
    }
  });

  it('shows the categories without a rule when there are no rules at all', async () => {
    renderEmptyList();
    await screen.findByText(t.empty.title);
    expect(screen.getByText(t.missing.title)).toBeInTheDocument();
    const expected = makeAdminRules().categoriesWithoutRule;
    expect(
      screen.getByRole('link', { name: expected[0].name[lang] }),
    ).toBeInTheDocument();
  });

  it('sends every object rule id when an object group is reordered', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const extraObject = makeAdminRule({
      id: adminUuid(9001),
      level: 'OBJECT',
      categoryId: null,
      name: { en: 'Extra object A', uk: 'Додатковий об’єкт А' },
      quantityFormula: null,
      laborFormula: null,
      sortOrder: 4,
    });
    const secondObject = makeAdminRule({
      id: adminUuid(9002),
      level: 'OBJECT',
      categoryId: null,
      name: { en: 'Extra object B', uk: 'Додатковий об’єкт Б' },
      quantityFormula: null,
      laborFormula: null,
      sortOrder: 5,
    });
    const items = [...makeAdminRules().items, extraObject, secondObject];
    mockGets(items);
    renderWithProviders(
      <AdminSessionProvider>
        <RuleList />
      </AdminSessionProvider>,
      { locale, url: '/admin/pricing/rules' },
    );
    await screen.findByRole('link', { name: extraObject.name[lang] });

    fireEvent.click(
      screen.getByRole('button', {
        name: t.list.moveDown.replace('{name}', extraObject.name[lang]),
      }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    const ids = (put.mock.calls[0][1] as { body: { ids: string[] } }).body.ids;
    expect(put.mock.calls[0][0]).toBe(orderUrl);
    const objectIds = items
      .filter((rule) => rule.level === 'OBJECT')
      .map((rule) => rule.id);
    expect([...ids].sort()).toEqual([...objectIds].sort());
    expect(ids.indexOf(secondObject.id)).toBeLessThan(
      ids.indexOf(extraObject.id),
    );
    expect(ids.indexOf(adminIds.rules.objectBase)).toBe(0);
  });

  it('offers no drag or move controls outside the object level', async () => {
    renderList();
    const laminate = makeAdminRules().items.find(
      (item) => item.id === adminIds.rules.categoryLaminate,
    ) as AdminRule;
    const base = makeAdminRules().items.find(
      (item) => item.id === adminIds.rules.objectBase,
    ) as AdminRule;
    await screen.findByRole('link', { name: laminate.name[lang] });

    const control = (label: string, rule: AdminRule) =>
      screen.queryAllByRole('button', {
        name: label.replace('{name}', rule.name[lang]),
      });
    expect(control(t.list.drag, base)).toHaveLength(1);
    for (const rule of makeAdminRules().items) {
      if (rule.level === 'OBJECT') continue;
      for (const label of [t.list.drag, t.list.moveUp, t.list.moveDown]) {
        expect(control(label, rule)).toHaveLength(0);
      }
    }
  });
});

describe.each(forEachLocale)('RuleForm (%s)', (locale) => {
  const { t, formula, form } = texts(locale);
  const lang = locale as 'en' | 'uk';
  const b = catalogs[lang].AdminRules.builder;
  const saveName = new RegExp(`^${form.save}$`);
  const nameLabel = (language: 'en' | 'uk') =>
    `${t.form.name} (${texts(locale).fields.languages[language]})`;

  const renderRule = (ruleId?: string, items?: AdminRule[]) => {
    mockGets(items);
    return renderWithProviders(
      <AdminSessionProvider>
        <RuleForm ruleId={ruleId} />
      </AdminSessionProvider>,
      {
        locale,
        url: ruleId
          ? `/admin/pricing/rules/${ruleId}`
          : '/admin/pricing/rules/new',
      },
    );
  };

  const waitForBuilder = () => screen.findByText(b.summary.title);
  const rule = (id: string) =>
    makeAdminRules().items.find((item) => item.id === id) as AdminRule;
  const pick = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const fillNames = () => {
    fireEvent.change(screen.getByLabelText(nameLabel('en')), {
      target: { value: 'Wiring' },
    });
    fireEvent.change(screen.getByLabelText(nameLabel('uk')), {
      target: { value: 'Проводка' },
    });
  };
  const save = () =>
    fireEvent.click(screen.getByRole('button', { name: saveName }));

  it('shows the material builder and no base component for a new category rule, axe clean', async () => {
    const { container } = renderRule();
    await waitForBuilder();

    expect(screen.getByLabelText(b.material.measure)).toHaveValue('floorArea');
    expect(screen.getByLabelText(b.material.waste)).toBeChecked();
    expect(screen.getByLabelText(b.material.laborEnabled)).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: b.material.addAddon }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t.form.category)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.form.baseComponent)).toBeNull();
    expect(screen.queryByRole('textbox', { name: /formula/i })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('gives every level its own default template and resets it when the level changes', async () => {
    renderRule();
    await waitForBuilder();
    const level = screen.getByLabelText(t.form.level);

    pick(b.material.measure, 'wallArea');
    fireEvent.click(screen.getByLabelText(b.material.waste));
    fireEvent.change(level, { target: { value: 'MATERIAL_TYPE' } });
    expect(screen.getByLabelText(t.form.materialType)).toBeInTheDocument();
    expect(screen.getByLabelText(b.material.measure)).toHaveValue('floorArea');
    expect(screen.getByLabelText(b.material.waste)).toBeChecked();

    fireEvent.change(level, { target: { value: 'SURFACE' } });
    expect(screen.getByLabelText(t.form.surface)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.form.category)).toBeNull();
    expect(screen.queryByLabelText(b.material.measure)).toBeNull();
    expect(screen.getByLabelText(b.composite.measure)).toHaveValue(
      'surfaceArea',
    );
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(3);

    fireEvent.change(level, { target: { value: 'OBJECT' } });
    expect(screen.getByLabelText(t.form.baseComponent)).toBeInTheDocument();
    expect(screen.getByLabelText(b.composite.measure)).toHaveValue(
      'roomsFloorArea',
    );
  });

  it('creates an object base component after a server formula check', async () => {
    post.mockImplementation((path: string) =>
      path === validateUrl
        ? Promise.resolve(validResponse)
        : Promise.resolve(ok(makeAdminRule({ id: adminUuid(990) }))),
    );
    const { router } = renderRule();
    await waitForBuilder();

    fireEvent.change(screen.getByLabelText(t.form.level), {
      target: { value: 'OBJECT' },
    });
    fireEvent.click(screen.getByLabelText(t.form.baseComponent));
    fillNames();
    pick(b.composite.addCoefficient, 'putty_layers');
    save();

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(rulesUrl, expect.anything()),
    );
    expect(post).toHaveBeenCalledWith(validateUrl, {
      body: {
        level: 'OBJECT',
        quantityFormula: null,
        costFormula: 'roomsFloorArea * coef.putty_layers',
        laborFormula: null,
      },
    });
    expect(post).toHaveBeenCalledWith(rulesUrl, {
      body: {
        level: 'OBJECT',
        categoryId: null,
        materialTypeId: null,
        surface: null,
        baseComponent: true,
        name: { en: 'Wiring', uk: 'Проводка' },
        quantityFormula: null,
        costFormula: 'roomsFloorArea * coef.putty_layers',
        laborFormula: null,
      },
    });
    await waitFor(() => expect(toastMessages()).toContain(form.savedCost));
    expect(router.push).toHaveBeenCalled();
  });

  it('blocks saving while the template has problems and explains them', async () => {
    renderRule();
    await waitForBuilder();

    fireEvent.change(screen.getByLabelText(t.form.level), {
      target: { value: 'SURFACE' },
    });
    fillNames();
    expect(screen.getByRole('button', { name: saveName })).toBeDisabled();
    const measure = catalogs[lang].AdminFormula.vars.surfaceArea.label;
    expect(
      screen.getByText(
        b.problems.EMPTY_COEFFICIENTS.replace('{subject}', measure),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(b.summary.title)).toBeNull();

    pick(b.composite.addCoefficient, 'putty_layers');
    expect(screen.getByRole('button', { name: saveName })).toBeEnabled();
    expect(post).not.toHaveBeenCalled();
  });

  it('blocks saving while a surcharge has no coefficient', async () => {
    renderRule();
    await waitForBuilder();
    fillNames();
    fireEvent.click(screen.getByRole('button', { name: b.material.addAddon }));

    expect(screen.getByRole('button', { name: saveName })).toBeDisabled();
    expect(screen.getByText(b.problems.EMPTY_KEY)).toBeInTheDocument();
  });

  it('does not save when the server check rejects the formulas', async () => {
    post.mockResolvedValue(
      ok({
        valid: false,
        coefficientKeys: [],
        errors: [
          { formula: 'cost', code: 'UNEXPECTED_END', position: 4, length: 0 },
        ],
      }),
    );
    renderRule();
    await waitForBuilder();
    fireEvent.change(screen.getByLabelText(t.form.level), {
      target: { value: 'OBJECT' },
    });
    fillNames();
    pick(b.composite.addCoefficient, 'putty_layers');
    save();

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(validateUrl, expect.anything()),
    );
    expect(post).not.toHaveBeenCalledWith(rulesUrl, expect.anything());
  });

  it('opens an existing template rule in the builder with its values', async () => {
    const laminate = rule(adminIds.rules.categoryLaminate);
    renderRule(laminate.id);
    await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();

    expect(screen.getByLabelText(t.form.level)).toBeDisabled();
    expect(screen.getByLabelText(t.form.category)).toBeDisabled();
    expect(screen.getByLabelText(t.form.category)).toHaveValue(
      laminate.categoryId,
    );
    expect(screen.getByLabelText(b.material.measure)).toHaveValue('floorArea');
    expect(screen.getByLabelText(b.material.waste)).toBeChecked();
    expect(screen.getByLabelText(b.material.laborEnabled)).toBeChecked();
    expect(screen.getByLabelText(b.material.laborRate)).toHaveValue(
      'labor_per_sqm',
    );
    expect(screen.queryByText(b.readOnly.title)).toBeNull();

    const tile = rule(adminIds.rules.materialTile);
    expect(tile.costFormula).toContain('coef.tile_adhesive_kg_per_sqm');
  });

  it('opens a material type rule with a surcharge', async () => {
    renderRule(adminIds.rules.materialTile);
    await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();

    expect(
      screen.getByRole('group', {
        name: b.material.addon.replace('{n}', '1'),
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(b.material.addonCoefficient)).toHaveValue(
      'tile_adhesive_kg_per_sqm',
    );
  });

  it('opens a composite rule with its coefficients as chips', async () => {
    renderRule(adminIds.rules.objectBase);
    await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();

    expect(screen.getByLabelText(b.composite.measure)).toHaveValue('totalArea');
    expect(
      screen.getByRole('button', {
        name: b.composite.removeCoefficient.replace(
          '{name}',
          lang === 'uk' ? 'Шари шпаклівки' : 'Putty layers',
        ),
      }),
    ).toBeInTheDocument();
  });

  it('sends the revision and the unchanged formulas when only the name changes', async () => {
    patch.mockResolvedValue(ok(makeAdminRule()));
    post.mockResolvedValue(validResponse);
    const laminate = makeAdminRule();
    renderRule(laminate.id);
    const name = await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();

    fireEvent.change(name, { target: { value: 'Laminate v2' } });
    save();

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch).toHaveBeenCalledWith(itemUrl, {
      params: { path: { id: laminate.id } },
      body: {
        name: { en: 'Laminate v2', uk: laminate.name.uk },
        quantityFormula: laminate.quantityFormula,
        costFormula: laminate.costFormula,
        laborFormula: laminate.laborFormula,
        baseComponent: false,
        revision: laminate.revision,
      },
    });
  });

  it('generates the formulas from the builder controls when saving', async () => {
    const laminate = makeAdminRule();
    patch.mockResolvedValue(ok(laminate));
    post.mockResolvedValue(validResponse);
    renderRule(laminate.id);
    await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();

    fireEvent.click(screen.getByLabelText(b.material.waste));
    fireEvent.click(screen.getByLabelText(b.material.laborEnabled));
    fireEvent.click(screen.getByRole('button', { name: b.material.addAddon }));
    pick(b.material.addonCoefficient, 'heated_floor_per_sqm');
    save();

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(validateUrl, {
      body: {
        level: 'CATEGORY',
        quantityFormula: 'floorArea',
        costFormula: 'quantity * (price + coef.heated_floor_per_sqm)',
        laborFormula: null,
      },
    });
    expect(patch.mock.calls[0][1].body).toMatchObject({
      quantityFormula: 'floorArea',
      costFormula: 'quantity * (price + coef.heated_floor_per_sqm)',
      laborFormula: null,
    });
  });

  it('updates the readable summary live', async () => {
    renderRule(makeAdminRule().id);
    await waitForBuilder();
    const summary = () =>
      (screen.getByText(b.summary.title).closest('section') as HTMLElement)
        .textContent;

    expect(summary()).toContain(catalogs[lang].AdminFormula.vars.waste.label);
    fireEvent.click(screen.getByLabelText(b.material.waste));
    expect(summary()).not.toContain(
      catalogs[lang].AdminFormula.vars.waste.label,
    );
  });

  it('enables saving only after a builder change', async () => {
    renderRule(makeAdminRule().id);
    await waitForBuilder();
    expect(screen.getByRole('button', { name: saveName })).toBeDisabled();

    fireEvent.click(screen.getByLabelText(b.material.waste));
    expect(screen.getByRole('button', { name: saveName })).toBeEnabled();
    fireEvent.click(screen.getByLabelText(b.material.waste));
    expect(screen.getByRole('button', { name: saveName })).toBeDisabled();
  });

  it('shows a rule that does not fit a template read-only and saves its formulas unchanged', async () => {
    const ceiling = rule(adminIds.rules.surfaceCeiling);
    patch.mockResolvedValue(ok(ceiling));
    post.mockResolvedValue(validResponse);
    const { container } = renderRule(ceiling.id);
    const name = await screen.findByLabelText(nameLabel('en'));

    expect(await screen.findByText(b.readOnly.title)).toBeInTheDocument();
    expect(screen.getByText(b.readOnly.text)).toBeInTheDocument();
    expect(screen.queryByLabelText(b.composite.measure)).toBeNull();
    expect(
      screen.queryByRole('button', { name: b.composite.addTerm }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: form.delete })).toBeVisible();
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.change(name, { target: { value: 'Ceiling v2' } });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: saveName })).toBeEnabled(),
    );
    save();

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body).toMatchObject({
      quantityFormula: null,
      costFormula: ceiling.costFormula,
      laborFormula: null,
    });
  });

  it('shows the conflict banner on a stale revision', async () => {
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    post.mockResolvedValue(validResponse);
    renderRule(makeAdminRule().id);
    const name = await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();
    fireEvent.change(name, { target: { value: 'Changed' } });
    save();

    expect(
      await screen.findByRole('button', { name: form.conflict.accept }),
    ).toBeInTheDocument();
  });

  it('shows the in-use message when deleting fails', async () => {
    del.mockResolvedValue(failure(makeAdminFailure(409, 'RULE_IN_USE')));
    renderRule(makeAdminRule().id);
    await screen.findByLabelText(nameLabel('en'));

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const confirm = await screen.findByRole('dialog');
    fireEvent.click(
      within(confirm).getByRole('button', { name: t.delete.confirm }),
    );

    expect(
      await screen.findByText(catalogs[lang].AdminErrors.inUse),
    ).toBeInTheDocument();
  });

  it('opens the reauth dialog when the session expires during the server check and continues the save', async () => {
    const laminate = makeAdminRule();
    patch.mockResolvedValue(ok(laminate));
    let validations = 0;
    post.mockImplementation((path: string) => {
      if (path === validateUrl) {
        validations += 1;
        return Promise.resolve(
          validations === 1
            ? failure(adminErrors.unauthenticated())
            : validResponse,
        );
      }
      return Promise.resolve(ok(makeAdminMe()));
    });
    renderRule(laminate.id);
    const name = await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();
    fireEvent.change(name, { target: { value: 'Laminate v2' } });
    save();

    const dialog = await screen.findByRole('dialog', {
      name: catalogs[lang].Admin.session.reauth.title,
    });
    const inputs = dialog.querySelectorAll('input');
    fireEvent.change(inputs[1] as HTMLInputElement, {
      target: { value: 'secret' },
    });
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    expect(validations).toBe(2);
  });

  it('shows a general banner when saving fails with a formula error from the server', async () => {
    post.mockResolvedValue(validResponse);
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(422, 'FORMULA_INVALID', {
          params: {
            errors: [
              {
                formula: 'cost',
                code: 'FORMULA_SYNTAX',
                position: 2,
                length: 1,
              },
            ],
          },
        }),
      ),
    );
    renderRule(makeAdminRule().id);
    const name = await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();
    fireEvent.change(name, { target: { value: 'Laminate v2' } });
    save();

    expect(
      await screen.findByText(catalogs[lang].AdminErrors.formula),
    ).toBeInTheDocument();
  });

  it('shows a general error when the server rejects the formulas without details', async () => {
    post.mockResolvedValue(
      ok({ valid: false, coefficientKeys: [], errors: [] }),
    );
    renderRule(makeAdminRule().id);
    const name = await screen.findByLabelText(nameLabel('en'));
    await waitForBuilder();
    fireEvent.change(name, { target: { value: 'Laminate v2' } });
    save();

    expect(await screen.findByText(formula.serverRejected)).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it('notifies that the cost is affected after deleting a rule', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    renderRule(makeAdminRule().id);
    await screen.findByLabelText(nameLabel('en'));

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const confirm = await screen.findByRole('dialog');
    fireEvent.click(
      within(confirm).getByRole('button', { name: t.delete.confirm }),
    );

    await waitFor(() => expect(toastMessages()).toContain(form.savedCost));
  });

  it('marks an orphaned rule on its page', async () => {
    renderRule(adminIds.rules.orphan);
    expect(await screen.findByText(t.orphan.title)).toBeInTheDocument();
  });

  it('shows a not-found state for an unknown rule', async () => {
    renderRule(adminUuid(12345));
    expect(await screen.findByText(t.form.notFoundTitle)).toBeInTheDocument();
  });
});

describe.each(forEachLocale)(
  'applicable rules on the category page (%s)',
  (locale) => {
    const { t } = texts(locale);
    const lang = locale as 'en' | 'uk';

    const renderCategory = (id: string) => {
      mockGets();
      get.mockImplementation(
        (
          (original) => (path: string) =>
            path === '/api/v1/admin/room-types'
              ? Promise.resolve(ok({ items: [] }))
              : original(path)
        )(get.getMockImplementation() as (p: string) => unknown),
      );
      return renderWithProviders(
        <AdminSessionProvider>
          <CategoryForm categoryId={id} />
        </AdminSessionProvider>,
        { locale, url: `/admin/catalog/categories/${id}` },
      );
    };

    it('lists the category rule and material type rules with links, axe clean', async () => {
      const { container } = renderCategory(category.id);
      const rules = makeAdminRules().items;
      const laminate = rules.find(
        (rule) => rule.id === adminIds.rules.categoryLaminate,
      ) as AdminRule;
      const tile = rules.find(
        (rule) => rule.id === adminIds.rules.materialTile,
      ) as AdminRule;

      const section = (await screen.findByRole('region', {
        name: t.applicable.title,
      })) as HTMLElement;
      const laminateLink = await within(section).findByRole('link', {
        name: laminate.name[lang],
      });
      expect(laminateLink).toHaveAttribute(
        'href',
        expect.stringContaining(`/admin/pricing/rules/${laminate.id}`),
      );
      expect(
        within(section).getByText(t.applicable.categoryScope),
      ).toBeInTheDocument();
      expect(
        within(section).getByRole('link', { name: tile.name[lang] }),
      ).toBeInTheDocument();
      const tileName = makeAdminMaterialTypes().items.find(
        (type) => type.id === tile.materialTypeId,
      )?.name[lang] as string;
      expect(
        within(section).getByText(
          t.applicable.materialScope.replace('{name}', tileName),
        ),
      ).toBeInTheDocument();
      expect(within(section).queryByText(t.applicable.missing)).toBeNull();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('warns when the category has no applicable rule', async () => {
      const bare = makeAdminCategories().items[1];
      renderCategory(bare.id);
      const section = (await screen.findByRole('region', {
        name: t.applicable.title,
      })) as HTMLElement;
      expect(
        await within(section).findByText(t.applicable.missing),
      ).toBeInTheDocument();
    });
  },
);
