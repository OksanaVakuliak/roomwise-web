import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import {
  makeAdminDraftTemplate,
  makeAdminLayerTemplate,
  makeAdminLayerTemplates,
} from '@/test/fixtures/admin/cuts';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import { makeAdminOptions } from '@/test/fixtures/admin/options';
import { makeAdminRules } from '@/test/fixtures/admin/rules';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { LayerTemplateForm, LayerTemplates } from './index';

vi.setConfig({ testTimeout: 30_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn(), DELETE: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const patch = vi.mocked(api.PATCH) as unknown as ReturnType<typeof vi.fn>;
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const listUrl = '/api/v1/admin/cuts/layer-templates';
const itemUrl = '/api/v1/admin/cuts/layer-templates/{id}';
const statusUrl = '/api/v1/admin/cuts/layer-templates/{id}/status';

const ok = (data: unknown) => ({ data, response: { status: 200 } });
const failure = (error: { status: number; body: unknown }) => ({
  error: error.body,
  response: { status: error.status },
});

const message = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, String(value)),
    template,
  );

const toastMessages = () =>
  useToasts.getState().items.map((item) => item.message);

type Surface = 'FLOOR' | 'WALLS' | 'CEILING';
type Query = { params?: { query?: { surface?: Surface; kind?: string } } };

function mockApi(template?: ReturnType<typeof makeAdminLayerTemplate>) {
  get.mockImplementation((path: string, init?: Query) => {
    switch (path) {
      case listUrl: {
        const surface = init?.params?.query?.surface;
        const { items } = makeAdminLayerTemplates();
        return Promise.resolve(
          ok({
            items: surface
              ? items.filter((item) => item.surface === surface)
              : items,
          }),
        );
      }
      case itemUrl:
        return Promise.resolve(ok(template));
      case '/api/v1/admin/categories':
        return Promise.resolve(ok(makeAdminCategories()));
      case '/api/v1/admin/material-types':
        return Promise.resolve(ok(makeAdminMaterialTypes()));
      case '/api/v1/admin/pricing/coefficients':
        return Promise.resolve(ok(makeAdminCoefficients()));
      case '/api/v1/admin/pricing/rules':
        return Promise.resolve(ok(makeAdminRules()));
      case '/api/v1/admin/options': {
        const kind = init?.params?.query?.kind;
        const { items } = makeAdminOptions();
        return Promise.resolve(
          ok({ items: items.filter((item) => item.kind === kind) }),
        );
      }
      default:
        return Promise.resolve(ok(makeAdminMe()));
    }
  });
}

const draftFloor = () => makeAdminLayerTemplate({ status: 'DRAFT' });

beforeEach(() => {
  vi.clearAllMocks();
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('LayerTemplates (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminCuts.templates.list;
  const surfaces = catalogs[lang].AdminCuts.surfaces;
  const status = catalogs[lang].Admin.status;
  const { items } = makeAdminLayerTemplates();
  const [floor, walls, ceiling] = items;

  const setup = async () => {
    mockApi();
    const view = renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplates />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/layer-templates' },
    );
    await screen.findByRole('link', { name: floor.name[lang] });
    return view;
  };

  it('groups the templates by surface with status badges', async () => {
    await setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.title,
    );
    for (const surface of [floor, walls, ceiling]) {
      expect(
        screen.getByRole('heading', { name: surfaces[surface.surface] }),
      ).toBeInTheDocument();
    }
    expect(screen.getAllByText(status.PUBLISHED)).toHaveLength(2);
    expect(screen.getAllByText(status.DRAFT)).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: floor.name[lang] }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(`/admin/cuts/layer-templates/${floor.id}`),
    );
    expect(screen.getByRole('link', { name: t.new })).toHaveAttribute(
      'href',
      expect.stringContaining('/admin/cuts/layer-templates/new'),
    );
  });

  it('filters by surface', async () => {
    await setup();
    fireEvent.change(screen.getByLabelText(t.filterSurface), {
      target: { value: 'WALLS' },
    });

    expect(
      await screen.findByRole('link', { name: walls.name[lang] }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: floor.name[lang] }),
    ).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(listUrl, {
      params: { query: { surface: 'WALLS' } },
    });
  });

  it('labels a template without a name', async () => {
    const unnamed = makeAdminLayerTemplate({ name: { en: '', uk: '' } });
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path === listUrl ? ok({ items: [unnamed] }) : ok(makeAdminMe()),
      ),
    );
    renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplates />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/layer-templates' },
    );

    expect(
      await screen.findByRole('link', { name: t.unnamed }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(`/admin/cuts/layer-templates/${unnamed.id}`),
    );
  });

  it('shows an empty state and has no a11y violations', async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(path === listUrl ? ok({ items: [] }) : ok(makeAdminMe())),
    );
    const { container } = renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplates />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/layer-templates' },
    );
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no a11y violations with templates', async () => {
    const { container } = await setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe.each(forEachLocale)('LayerTemplateForm (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const catalog = catalogs[lang];
  const t = catalog.AdminCuts.templates.form;
  const cuts = catalog.AdminCuts;
  const form = catalog.Admin.form;
  const fields = catalog.Admin.fields;
  const errors = catalog.Errors;
  const saveName = new RegExp(`^${form.save}$`);
  const names = (key: string) => `${key} (${fields.languages.en})`;
  const namesUk = (key: string) => `${key} (${fields.languages.uk})`;
  const coefficients = makeAdminCoefficients().items;
  const rules = makeAdminRules().items;
  const baseRule = rules.find((rule) => rule.baseComponent);
  const smartHome = makeAdminOptions().items.find(
    (option) => option.id === adminIds.options.smartHome,
  );
  const engineering = makeAdminOptions().items.filter(
    (option) => option.kind === 'ENGINEERING',
  );

  const renderEdit = (template: ReturnType<typeof makeAdminLayerTemplate>) => {
    mockApi(template);
    return renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplateForm templateId={template.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/cuts/layer-templates/${template.id}` },
    );
  };

  const renderNew = () => {
    mockApi();
    return renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplateForm />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/layer-templates/new' },
    );
  };

  const row = (n: number) =>
    screen.getByRole('group', { name: message(t.layerGroup, { n }) });

  const fillLayer = (n: number) => {
    const scope = within(row(n));
    fireEvent.change(scope.getByLabelText(t.layerKey), {
      target: { value: 'finish' },
    });
    fireEvent.change(scope.getByLabelText(names(t.layerName)), {
      target: { value: 'Paint' },
    });
    fireEvent.change(scope.getByLabelText(namesUk(t.layerName)), {
      target: { value: 'Фарба' },
    });
    return scope;
  };

  it('shows the template and has no a11y violations', async () => {
    const template = draftFloor();
    const { container } = renderEdit(template);
    expect(await screen.findByLabelText(names(t.name))).toHaveValue(
      template.name.en,
    );
    expect(within(row(1)).getByLabelText(t.layerKey)).toHaveValue('finish');
    expect(within(row(3)).getByLabelText(t.heatedFloor)).toHaveValue('only');
    expect(within(row(4)).getByLabelText(t.layerKey)).toHaveValue('screed');
    expect(
      within(row(4)).getByLabelText(cuts.existing.PRE_FINISH),
    ).toBeChecked();
    expect(
      within(row(4)).getByLabelText(cuts.existing.ROUGH),
    ).not.toBeChecked();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('titles a template without a name', async () => {
    renderEdit(makeAdminLayerTemplate({ name: { en: '', uk: '' } }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: message(t.editTitle, { name: t.unnamed }),
      }),
    ).toBeInTheDocument();
  });

  it('creates a template with a layer', async () => {
    post.mockResolvedValue(ok(makeAdminLayerTemplate()));
    const { router } = renderNew();
    await screen.findByLabelText(t.category);

    fireEvent.change(screen.getByLabelText(names(t.name)), {
      target: { value: 'Walls' },
    });
    fireEvent.change(screen.getByLabelText(namesUk(t.name)), {
      target: { value: 'Стіни' },
    });
    fireEvent.change(screen.getByLabelText(t.surface), {
      target: { value: 'WALLS' },
    });
    await screen.findByRole('option', {
      name: makeAdminCategories().items.find(
        (item) => item.id === adminIds.categories.wallFinish,
      )?.name[lang],
    });
    fireEvent.change(screen.getByLabelText(t.category), {
      target: { value: adminIds.categories.wallFinish },
    });
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    const scope = fillLayer(1);
    fireEvent.change(scope.getByLabelText(t.hatch), {
      target: { value: 'paint' },
    });
    fireEvent.change(scope.getByLabelText(new RegExp(`^${t.thickness}`)), {
      target: { value: '12' },
    });
    fireEvent.change(scope.getByLabelText(t.binding), {
      target: { value: 'ACCESSORY' },
    });
    await within(await scope.findByLabelText(t.coefficient)).findByRole(
      'option',
      { name: coefficients[0].name[lang] },
    );
    fireEvent.change(scope.getByLabelText(t.coefficient), {
      target: { value: coefficients[0].key },
    });
    fireEvent.click(scope.getByLabelText(cuts.existing.LIVED_IN));
    fireEvent.click(scope.getByLabelText(cuts.existing.ROUGH));
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(listUrl, {
      body: {
        surface: 'WALLS',
        categoryId: adminIds.categories.wallFinish,
        name: { en: 'Walls', uk: 'Стіни' },
        layers: [
          {
            key: 'finish',
            name: { en: 'Paint', uk: 'Фарба' },
            hatch: 'paint',
            thicknessMm: 12,
            binding: { kind: 'ACCESSORY', coefficientKey: coefficients[0].key },
            existingFrom: ['ROUGH', 'LIVED_IN'],
            role: 'LAYER',
          },
        ],
      },
    });
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(toastMessages()).toContain(form.saved);
  });

  it('offers only matching categories for the chosen surface', async () => {
    renderNew();
    const category = await screen.findByLabelText(t.category);
    await within(category).findByRole('option', {
      name: makeAdminCategories().items.find(
        (item) => item.id === adminIds.categories.flooring,
      )?.name[lang],
    });
    expect(
      within(category).queryByRole('option', {
        name: makeAdminCategories().items.find(
          (item) => item.id === adminIds.categories.wallFinish,
        )?.name[lang],
      }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(t.surface), {
      target: { value: 'CEILING' },
    });
    expect(
      await within(category).findByRole('option', {
        name: makeAdminCategories().items.find(
          (item) => item.id === adminIds.categories.ceilingFinish,
        )?.name[lang],
      }),
    ).toBeInTheDocument();
  });

  it('shows the dependent field for every binding kind', async () => {
    renderNew();
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    const scope = within(row(1));
    const binding = scope.getByLabelText(t.binding);
    const dependents = [t.coefficient, t.rule, t.option];

    const shown = () =>
      dependents.filter((label) => scope.queryByLabelText(label) !== null);
    const expectShown = (expected: string[]) =>
      waitFor(() => expect(shown()).toEqual(expected));

    expect(shown()).toEqual([]);

    fireEvent.change(binding, { target: { value: 'ACCESSORY' } });
    await expectShown([t.coefficient]);
    const coefficient = scope.getByLabelText(t.coefficient);
    for (const item of coefficients) {
      expect(
        await within(coefficient).findByRole('option', {
          name: item.name[lang],
        }),
      ).toBeInTheDocument();
    }

    fireEvent.change(binding, { target: { value: 'BASE' } });
    await expectShown([t.rule]);
    const baseSelect = scope.getByLabelText(t.rule);
    expect(
      await within(baseSelect).findByRole('option', {
        name: baseRule?.name[lang],
      }),
    ).toBeInTheDocument();
    const baseOptions = within(baseSelect)
      .getAllByRole('option')
      .filter((option) => (option as HTMLOptionElement).value !== '');
    expect(baseOptions).toHaveLength(
      rules.filter((rule) => rule.level === 'OBJECT' && rule.baseComponent)
        .length,
    );

    fireEvent.change(binding, { target: { value: 'PREP' } });
    await expectShown([t.rule]);
    const prepSelect = scope.getByLabelText(t.rule);
    expect(
      within(prepSelect).getByRole('option', { name: t.rulePrepPlaceholder }),
    ).toBeInTheDocument();
    expect(within(prepSelect).getAllByRole('option')).toHaveLength(
      baseOptions.length + 1,
    );

    fireEvent.change(binding, { target: { value: 'OPTION' } });
    await expectShown([t.option]);
    const optionSelect = scope.getByLabelText(t.option);
    for (const item of engineering) {
      expect(
        await within(optionSelect).findByRole('option', {
          name: item.name[lang],
        }),
      ).toBeInTheDocument();
    }
    expect(
      within(optionSelect).queryByRole('option', { name: 'Smart home kit' }),
    ).not.toBeInTheDocument();

    fireEvent.change(binding, { target: { value: 'FINISH' } });
    await expectShown([]);
  });

  it('requires the dependent value before saving', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    fillLayer(1);
    fireEvent.change(within(row(1)).getByLabelText(t.binding), {
      target: { value: 'OPTION' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(within(row(1)).getByLabelText(t.option)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('moves a layer down with the buttons and saves the order', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.moveDown, { name: template.layers[0].name[lang] }),
      }),
    );
    expect(within(row(1)).getByLabelText(t.layerKey)).toHaveValue('underlay');
    expect(within(row(2)).getByLabelText(t.layerKey)).toHaveValue('finish');
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    const body = patch.mock.calls[0][1].body;
    expect(body.revision).toBe(template.revision);
    expect(body.layers.map((layer: { key: string }) => layer.key)).toEqual([
      'underlay',
      'finish',
      'heating_cable',
      'screed',
      'slab',
    ]);
  });

  it('exposes keyboard-focusable drag handles and move buttons', async () => {
    const template = draftFloor();
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    const handle = screen.getByRole('button', {
      name: message(t.drag, { name: template.layers[1].name[lang] }),
    });
    handle.focus();
    expect(handle).toHaveFocus();
    expect(
      screen.getByRole('button', {
        name: message(t.moveUp, { name: template.layers[0].name[lang] }),
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', {
        name: message(t.moveDown, { name: template.layers[4].name[lang] }),
      }),
    ).toBeDisabled();
  });

  it('removes a layer and saves without it', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.remove, { name: template.layers[4].name[lang] }),
      }),
    );
    expect(
      screen.queryByRole('group', { name: message(t.layerGroup, { n: 5 }) }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(
      patch.mock.calls[0][1].body.layers.map(
        (layer: { key: string }) => layer.key,
      ),
    ).toEqual(['finish', 'underlay', 'heating_cable', 'screed']);
  });

  it('adds a layer at the end', async () => {
    const template = draftFloor();
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    expect(within(row(6)).getByLabelText(t.layerKey)).toHaveValue('');
  });

  it('blocks duplicate layer keys', async () => {
    const template = draftFloor();
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.change(within(row(2)).getByLabelText(t.layerKey), {
      target: { value: 'finish' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      (await screen.findAllByText(errors.KEY_TAKEN)).length,
    ).toBeGreaterThan(0);
    expect(patch).not.toHaveBeenCalled();
  });

  const thicknessInput = (n: number) =>
    within(row(n)).getByLabelText(new RegExp(`^${t.thickness}`));

  it('keeps a layer that applies only without heated floor unchanged', async () => {
    const base = draftFloor();
    const template = {
      ...base,
      layers: [
        base.layers[3],
        {
          ...base.layers[1],
          key: 'adhesive',
          when: { heatedFloor: false },
        },
      ],
    };
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    expect(within(row(2)).getByLabelText(t.heatedFloor)).toHaveValue('without');
    fireEvent.change(within(row(2)).getByLabelText(names(t.layerName)), {
      target: { value: 'Adhesive' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body.layers[1]).toEqual({
      ...template.layers[1],
      name: { ...template.layers[1].name, en: 'Adhesive' },
    });
  });

  it('writes the heated floor condition and omits it when any', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.change(within(row(3)).getByLabelText(t.heatedFloor), {
      target: { value: 'any' },
    });
    fireEvent.change(within(row(4)).getByLabelText(t.heatedFloor), {
      target: { value: 'without' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    const { layers } = patch.mock.calls[0][1].body;
    expect(layers[2]).not.toHaveProperty('when');
    expect(layers[3].when).toEqual({ heatedFloor: false });
  });

  it('saves a decimal thickness and rejects values out of range', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    for (const value of ['0.05', '201']) {
      fireEvent.change(thicknessInput(2), { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: saveName }));
      await waitFor(() =>
        expect(thicknessInput(2)).toHaveAttribute('aria-invalid', 'true'),
      );
      expect(patch).not.toHaveBeenCalled();
    }

    fireEvent.change(thicknessInput(2), { target: { value: '0.3' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body.layers[1].thicknessMm).toBe(0.3);
  });

  it('requires a thickness unless the layer is the finish', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    fillLayer(1);
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(thicknessInput(1)).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('hides and clears thickness and conditions when a layer becomes the finish', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.change(within(row(4)).getByLabelText(t.binding), {
      target: { value: 'FINISH' },
    });
    const scope = within(row(4));
    expect(scope.queryByLabelText(new RegExp(`^${t.thickness}`))).toBeNull();
    expect(scope.queryByLabelText(t.heatedFloor)).toBeNull();
    expect(scope.queryByLabelText(cuts.existing.ROUGH)).toBeNull();

    fireEvent.change(scope.getByLabelText(t.binding), {
      target: { value: 'NONE' },
    });
    expect(thicknessInput(4)).toHaveValue(null);
    expect(within(row(4)).getByLabelText(t.heatedFloor)).toHaveValue('any');
    fireEvent.change(scope.getByLabelText(t.binding), {
      target: { value: 'FINISH' },
    });

    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    const layer = patch.mock.calls[0][1].body.layers[3];
    expect(layer.binding).toEqual({ kind: 'FINISH' });
    expect(layer.existingFrom).toEqual([]);
    expect(layer).not.toHaveProperty('thicknessMm');
    expect(layer).not.toHaveProperty('when');
  });

  it('marks the thickness field on a server validation error', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(400, 'VALIDATION_FAILED', {
          fields: [
            {
              path: 'layers.1.thicknessMm',
              code: 'TOO_BIG',
              params: { max: 200 },
            },
          ],
        }),
      ),
    );
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.change(within(row(1)).getByLabelText(names(t.layerName)), {
      target: { value: 'Changed' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(thicknessInput(2)).toHaveAttribute('aria-invalid', 'true'),
    );
  });

  const failWith = (fields: { path: string; code: string }[]) =>
    patch.mockResolvedValue(
      failure(makeAdminFailure(400, 'VALIDATION_FAILED', { fields })),
    );

  const saveChanged = async (template: ReturnType<typeof draftFloor>) => {
    renderEdit(template);
    await screen.findByLabelText(names(t.name));
    fireEvent.change(within(row(1)).getByLabelText(names(t.layerName)), {
      target: { value: 'Changed' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
  };

  it.each([
    [2, 'layers.1.binding.coefficientKey', t.coefficient],
    [3, 'layers.2.binding.optionId', t.option],
    [4, 'layers.3.binding.ruleId', t.rule],
  ])(
    'marks the dependent select of layer %i on a server binding error',
    async (n, path, label) => {
      failWith([{ path, code: 'UNKNOWN_BASE_RULE' }]);
      await saveChanged(draftFloor());

      await waitFor(() =>
        expect(within(row(n)).getByLabelText(label)).toHaveAttribute(
          'aria-invalid',
          'true',
        ),
      );
    },
  );

  it('marks the heated floor select on a server when error', async () => {
    failWith([{ path: 'layers.2.when.heatedFloor', code: 'INVALID_VALUE' }]);
    await saveChanged(draftFloor());

    await waitFor(() =>
      expect(within(row(3)).getByLabelText(t.heatedFloor)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
  });

  it('offers a condition on an option and saves it', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(ok(template));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));
    const select = within(row(2)).getByLabelText(t.whenOption);
    expect(
      within(select).getByRole('option', { name: t.whenOptionNone }),
    ).toBeInTheDocument();
    expect(
      await within(select).findByRole('option', {
        name: smartHome?.name[lang],
      }),
    ).toBeInTheDocument();
    expect(
      within(select).getByRole('option', { name: engineering[0].name[lang] }),
    ).toBeInTheDocument();

    fireEvent.change(select, { target: { value: adminIds.options.smartHome } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body.layers[1].when).toEqual({
      optionId: adminIds.options.smartHome,
    });
  });

  it('hides the option condition for the finish layer', async () => {
    renderEdit(draftFloor());
    await screen.findByLabelText(names(t.name));
    expect(within(row(1)).queryByLabelText(t.whenOption)).toBeNull();
  });

  it('keeps a saved condition option the list no longer has', async () => {
    const base = draftFloor();
    const unknown = adminIds.options.cleaning.replace(/.$/, '9');
    const template = {
      ...base,
      layers: base.layers.map((layer, index) =>
        index === 1 ? { ...layer, when: { optionId: unknown } } : layer,
      ),
    };
    renderEdit(template);
    await screen.findByLabelText(names(t.name));
    const select = within(row(2)).getByLabelText(t.whenOption);
    await waitFor(() =>
      expect(
        within(select).getByRole('option', {
          name: message(t.missingChoice, { value: unknown }),
        }),
      ).toBeInTheDocument(),
    );
    expect(select).toHaveValue(unknown);
  });

  it('marks the option condition on a server error', async () => {
    failWith([{ path: 'layers.1.when.optionId', code: 'UNKNOWN_OPTION' }]);
    await saveChanged(draftFloor());

    await waitFor(() =>
      expect(within(row(2)).getByLabelText(t.whenOption)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
  });

  it('clears the thickness error while typing', async () => {
    const template = draftFloor();
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.change(thicknessInput(2), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() =>
      expect(thicknessInput(2)).toHaveAttribute('aria-invalid', 'true'),
    );

    fireEvent.change(thicknessInput(2), { target: { value: '5' } });
    await waitFor(() =>
      expect(thicknessInput(2)).not.toHaveAttribute('aria-invalid', 'true'),
    );
  });

  it('does not move an error to the next layer when its layer is removed', async () => {
    const base = draftFloor();
    const template = {
      ...base,
      layers: base.layers.map((layer) =>
        layer.key === 'underlay' ? { ...layer, thicknessMm: 4 } : layer,
      ),
    };
    failWith([{ path: 'layers.1.thicknessMm', code: 'INVALID_TYPE' }]);
    await saveChanged(template);
    await waitFor(() =>
      expect(thicknessInput(2)).toHaveAttribute('aria-invalid', 'true'),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.remove, { name: template.layers[1].name[lang] }),
      }),
    );
    expect(thicknessInput(2)).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('allows only one target when creating', async () => {
    post.mockResolvedValue(ok(makeAdminLayerTemplate()));
    renderNew();
    const category = await screen.findByLabelText(t.category);
    const material = screen.getByLabelText(t.materialType);
    await within(category).findByRole('option', {
      name: makeAdminCategories().items.find(
        (item) => item.id === adminIds.categories.flooring,
      )?.name[lang],
    });
    await within(material).findByRole('option', {
      name: makeAdminMaterialTypes().items[0].name[lang],
    });
    const materialId = makeAdminMaterialTypes().items[0].id;

    fireEvent.change(category, {
      target: { value: adminIds.categories.flooring },
    });
    fireEvent.change(material, { target: { value: materialId } });
    expect(category).toHaveValue('');
    expect(material).toHaveValue(materialId);

    fireEvent.change(category, {
      target: { value: adminIds.categories.flooring },
    });
    expect(material).toHaveValue('');

    fireEvent.change(material, { target: { value: materialId } });
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    fillLayer(1);
    fireEvent.change(within(row(1)).getByLabelText(t.thickness), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText(names(t.name)), {
      target: { value: 'Floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body).toMatchObject({
      materialTypeId: materialId,
    });
    expect(post.mock.calls[0][1].body).not.toHaveProperty('categoryId');
  });

  it('rejects a layer key in the wrong format', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    fillLayer(1);
    fireEvent.change(within(row(1)).getByLabelText(t.layerKey), {
      target: { value: 'Finish-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(await screen.findByText(t.layerKeyFormat)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('publishes a draft', async () => {
    const template = makeAdminDraftTemplate();
    post.mockResolvedValue(ok({ ...template, status: 'PUBLISHED' }));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.publish }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(statusUrl, {
        params: { path: { id: template.id } },
        body: { status: 'PUBLISHED', revision: template.revision },
      }),
    );
    expect(patch).not.toHaveBeenCalled();
  });

  it('saves pending edits before publishing', async () => {
    const template = makeAdminDraftTemplate();
    const saved = { ...template, revision: 'new-revision' };
    patch.mockResolvedValue(ok(saved));
    post.mockResolvedValue(ok({ ...saved, status: 'PUBLISHED' }));
    renderEdit(template);
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Ceiling 2' },
    });

    fireEvent.click(screen.getByRole('button', { name: form.publish }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(statusUrl, {
        params: { path: { id: template.id } },
        body: { status: 'PUBLISHED', revision: 'new-revision' },
      }),
    );
    expect(patch.mock.calls[0][1].body.name.en).toBe('Ceiling 2');
  });

  it('unpublishes and archives', async () => {
    const template = makeAdminLayerTemplate();
    post.mockResolvedValue(ok({ ...template, status: 'DRAFT' }));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.unpublish }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(statusUrl, {
        params: { path: { id: template.id } },
        body: { status: 'DRAFT', revision: template.revision },
      }),
    );

    post.mockClear();
    fireEvent.click(screen.getByRole('button', { name: form.archive }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        statusUrl,
        expect.objectContaining({
          body: expect.objectContaining({ status: 'ARCHIVED' }),
        }),
      ),
    );
  });

  it('blocks publishing without the Ukrainian name', async () => {
    const template = makeAdminDraftTemplate({
      name: { en: 'Ceiling', uk: '' },
    });
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.publish }));

    expect(
      (
        await screen.findAllByText(
          catalog.AdminErrors.field.TRANSLATION_MISSING,
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
  });

  it('explains that the target already has a published template', async () => {
    const template = makeAdminDraftTemplate();
    post.mockResolvedValue(
      failure(makeAdminFailure(422, 'TEMPLATE_TARGET_TAKEN')),
    );
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.publish }));

    expect(await screen.findByText(errors.TEMPLATE_TARGET_TAKEN)).toBeVisible();
  });

  it('deletes a draft after confirmation', async () => {
    const template = makeAdminDraftTemplate();
    del.mockResolvedValue(ok(undefined));
    const { router } = renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.confirm }),
    );

    await waitFor(() =>
      expect(del).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: template.id } },
      }),
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });

  it('explains that a published template cannot be deleted', async () => {
    const template = makeAdminLayerTemplate();
    del.mockResolvedValue(failure(makeAdminFailure(409, 'TEMPLATE_PUBLISHED')));
    renderEdit(template);
    await screen.findByLabelText(names(t.name));

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.confirm }),
    );

    expect(await screen.findByText(errors.TEMPLATE_PUBLISHED)).toBeVisible();
  });

  it('shows the conflict banner on a stale revision', async () => {
    const template = draftFloor();
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    renderEdit(template);
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Other' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      await screen.findByRole('button', { name: form.conflict.accept }),
    ).toBeInTheDocument();
  });

  it('shows a not-found state', async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path === itemUrl
          ? failure(makeAdminFailure(404, 'NOT_FOUND'))
          : ok(makeAdminMe()),
      ),
    );
    renderWithProviders(
      <AdminSessionProvider>
        <LayerTemplateForm templateId={adminIds.layerTemplates.floor} />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/layer-templates/missing' },
    );

    expect(await screen.findByText(t.notFoundTitle)).toBeInTheDocument();
  });

  it('refuses to save a new template without layers', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(names(t.name)), {
      target: { value: 'Floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t.layersRequired,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('disables adding a layer at the limit', async () => {
    renderEdit(draftFloor());
    await screen.findByLabelText(names(t.name));
    const add = screen.getByRole('button', { name: t.addLayer });
    expect(screen.queryByText(t.layersLimit)).not.toBeInTheDocument();

    for (let count = 5; count < 12; count += 1) {
      expect(add).toBeEnabled();
      fireEvent.click(add);
    }

    expect(add).toBeDisabled();
    expect(screen.getByText(t.layersLimit)).toBeInTheDocument();
  });

  it('shows a server error on the layer count', async () => {
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(400, 'VALIDATION_FAILED', {
          fields: [{ path: 'layers', code: 'TOO_MANY', params: { max: 12 } }],
        }),
      ),
    );
    await saveChanged(draftFloor());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      message(catalog.AdminErrors.field.TOO_MANY, { max: 12 }),
    );
  });

  it('has no a11y violations on the new form with a layer', async () => {
    const { container } = renderNew();
    await screen.findByLabelText(names(t.name));
    fireEvent.click(screen.getByRole('button', { name: t.addLayer }));
    fireEvent.change(within(row(1)).getByLabelText(t.binding), {
      target: { value: 'PREP' },
    });
    expect(await axe(container)).toHaveNoViolations();
  });
});
