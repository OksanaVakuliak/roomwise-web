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
import {
  makeAdminCompatibilityRule,
  makeAdminCompatibilityRules,
  makeAdminLayerTemplates,
} from '@/test/fixtures/admin/cuts';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import { makeAdminOptions } from '@/test/fixtures/admin/options';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { CompatibilityRuleForm, CompatibilityRules } from './index';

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
const listUrl = '/api/v1/admin/cuts/compatibility-rules';
const itemUrl = '/api/v1/admin/cuts/compatibility-rules/{id}';
const orderUrl = '/api/v1/admin/cuts/compatibility-rules/order';
const templatesUrl = '/api/v1/admin/cuts/layer-templates';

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

function mockApi(rule?: ReturnType<typeof makeAdminCompatibilityRule>) {
  get.mockImplementation((path: string, init?: Query) => {
    switch (path) {
      case listUrl:
        return Promise.resolve(ok(makeAdminCompatibilityRules()));
      case itemUrl:
        return Promise.resolve(ok(rule));
      case templatesUrl: {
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
      case '/api/v1/admin/categories':
        return Promise.resolve(ok(makeAdminCategories()));
      case '/api/v1/admin/material-types':
        return Promise.resolve(ok(makeAdminMaterialTypes()));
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

beforeEach(() => {
  vi.clearAllMocks();
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('CompatibilityRules (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const catalog = catalogs[lang];
  const t = catalog.AdminCuts.compatibility.list;
  const cuts = catalog.AdminCuts;
  const errors = catalog.AdminErrors;
  const [heated, drywall, wet] = makeAdminCompatibilityRules().items;

  const setup = async () => {
    mockApi();
    const view = renderWithProviders(
      <AdminSessionProvider>
        <CompatibilityRules />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/compatibility-rules' },
    );
    await screen.findByRole('link', { name: heated.message[lang].title });
    return view;
  };

  const toggle = (rule: typeof heated) =>
    screen.getByRole('switch', {
      name: message(t.toggle, { name: rule.message[lang].title }),
    });

  it('lists the rules in order with severity and state', async () => {
    await setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.title,
    );
    const names = screen
      .getAllByRole('link')
      .map((link) => link.textContent)
      .filter((text) =>
        [heated, drywall, wet].some(
          (rule) => rule.message[lang].title === text,
        ),
      );
    expect(names).toEqual([
      heated.message[lang].title,
      drywall.message[lang].title,
      wet.message[lang].title,
    ]);
    expect(screen.getAllByText(cuts.severities.PROBLEM)).toHaveLength(2);
    expect(screen.getAllByText(cuts.severities.HINT)).toHaveLength(1);
    expect(screen.getByText(heated.key)).toBeInTheDocument();
    expect(toggle(heated)).toBeChecked();
    expect(toggle(wet)).not.toBeChecked();
    expect(screen.getAllByText(t.disabled)).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: heated.message[lang].title }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(`/admin/cuts/compatibility-rules/${heated.id}`),
    );
    expect(screen.getByRole('link', { name: t.new })).toHaveAttribute(
      'href',
      expect.stringContaining('/admin/cuts/compatibility-rules/new'),
    );
  });

  it('saves the order after a move with the buttons', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    await setup();

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.moveDown, { name: heated.message[lang].title }),
      }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put).toHaveBeenCalledWith(orderUrl, {
      body: { ids: [drywall.id, heated.id, wet.id] },
    });
    expect(
      screen.getByRole('button', {
        name: message(t.drag, { name: heated.message[lang].title }),
      }),
    ).toBeInTheDocument();
  });

  it('shows an error when the order is rejected', async () => {
    put.mockResolvedValue(failure(makeAdminFailure(500, 'INTERNAL')));
    await setup();

    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.moveDown, { name: heated.message[lang].title }),
      }),
    );

    expect(await screen.findByText(t.reorderFailed)).toBeInTheDocument();
  });

  it('disables a rule from the list with its revision', async () => {
    patch.mockResolvedValue(ok({ ...heated, enabled: false }));
    await setup();

    fireEvent.click(toggle(heated));

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: heated.id } },
        body: { enabled: false, revision: heated.revision },
      }),
    );
  });

  it('enables a disabled rule', async () => {
    patch.mockResolvedValue(ok({ ...wet, enabled: true }));
    await setup();

    fireEvent.click(toggle(wet));

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: wet.id } },
        body: { enabled: true, revision: wet.revision },
      }),
    );
  });

  it('explains a stale revision on the toggle', async () => {
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    await setup();

    fireEvent.click(toggle(heated));

    expect(await screen.findByText(errors.stale)).toBeInTheDocument();
  });

  it('shows an empty state and has no a11y violations', async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(path === listUrl ? ok({ items: [] }) : ok(makeAdminMe())),
    );
    const { container } = renderWithProviders(
      <AdminSessionProvider>
        <CompatibilityRules />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/compatibility-rules' },
    );
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no a11y violations with rules', async () => {
    const { container } = await setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe.each(forEachLocale)('CompatibilityRuleForm (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const catalog = catalogs[lang];
  const t = catalog.AdminCuts.compatibility.form;
  const cuts = catalog.AdminCuts;
  const form = catalog.Admin.form;
  const fields = catalog.Admin.fields;
  const errors = catalog.Errors;
  const saveName = new RegExp(`^${form.save}$`);
  const named = (key: string, language: 'en' | 'uk') =>
    `${key} (${fields.languages[language]})`;
  const engineering = makeAdminOptions().items.filter(
    (option) => option.kind === 'ENGINEERING',
  );

  const renderEdit = (rule: ReturnType<typeof makeAdminCompatibilityRule>) => {
    mockApi(rule);
    return renderWithProviders(
      <AdminSessionProvider>
        <CompatibilityRuleForm ruleId={rule.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/cuts/compatibility-rules/${rule.id}` },
    );
  };

  const renderNew = () => {
    mockApi();
    return renderWithProviders(
      <AdminSessionProvider>
        <CompatibilityRuleForm />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/compatibility-rules/new' },
    );
  };

  const layerNames = {
    heating_cable: { en: 'Heating cable', uk: 'Гріючий кабель' },
    screed: { en: 'Screed', uk: 'Стяжка' },
    finish: { en: 'Wall covering', uk: 'Покриття стін' },
    wall: { en: 'Brick wall', uk: 'Цегляна стіна' },
  };
  const layerName = (key: keyof typeof layerNames) => layerNames[key][lang];
  const group = (name: string) => screen.getByRole('group', { name });

  const fillTexts = () => {
    const entries = [
      [t.messageTitle, 'Title', 'Заголовок'],
      [t.messageText, 'Text', 'Текст'],
      [t.messageSuggestion, 'Suggestion', 'Порада'],
      [t.tagOk, 'Fits', 'Підходить'],
      [t.tagBad, 'Does not fit', 'Не підходить'],
    ] as const;
    for (const [label, english, ukrainian] of entries) {
      fireEvent.change(screen.getByLabelText(named(label, 'en')), {
        target: { value: english },
      });
      fireEvent.change(screen.getByLabelText(named(label, 'uk')), {
        target: { value: ukrainian },
      });
    }
  };

  it('shows the rule and has no a11y violations', async () => {
    const rule = makeAdminCompatibilityRule();
    const { container } = renderEdit(rule);
    expect(await screen.findByLabelText(t.key)).toHaveValue(rule.key);
    expect(screen.getByLabelText(t.severity)).toHaveValue('PROBLEM');
    expect(screen.getByLabelText(t.surface)).toHaveValue('FLOOR');
    expect(screen.getByLabelText(t.heatedFloor)).toBeChecked();
    expect(
      within(group(t.roomTypes)).getByLabelText(cuts.roomTypes.BATHROOM),
    ).not.toBeChecked();
    expect(
      await within(group(t.layerKeys)).findByLabelText(
        layerName('heating_cable'),
      ),
    ).toBeChecked();
    expect(
      within(group(t.layerKeys)).getByLabelText(layerName('screed')),
    ).not.toBeChecked();
    expect(screen.getByLabelText(t.attribute)).toHaveValue(
      'heatedFloorCompatible',
    );
    expect(screen.getByLabelText(t.equals)).toHaveValue('true');
    expect(screen.getByLabelText(named(t.messageTitle, 'uk'))).toHaveValue(
      rule.message.uk.title,
    );
    expect(screen.getByLabelText(named(t.tagBad, 'en'))).toHaveValue(
      rule.tag.bad.en,
    );
    expect(screen.getByRole('switch', { name: t.enabled })).toBeChecked();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('creates a rule with every part of the condition', async () => {
    post.mockResolvedValue(ok(makeAdminCompatibilityRule()));
    const { router } = renderNew();
    await screen.findByLabelText(t.key);

    fireEvent.change(screen.getByLabelText(t.key), {
      target: { value: 'tile_on_drywall' },
    });
    fireEvent.change(screen.getByLabelText(t.severity), {
      target: { value: 'HINT' },
    });
    fireEvent.change(screen.getByLabelText(t.surface), {
      target: { value: 'WALLS' },
    });
    await within(screen.getByLabelText(t.category)).findByRole('option', {
      name: makeAdminCategories().items.find(
        (item) => item.id === adminIds.categories.wallFinish,
      )?.name[lang],
    });
    fireEvent.change(screen.getByLabelText(t.category), {
      target: { value: adminIds.categories.wallFinish },
    });
    await within(screen.getByLabelText(t.materialType)).findByRole('option', {
      name: makeAdminMaterialTypes().items.find(
        (item) => item.id === adminIds.materialTypes.tile,
      )?.name[lang],
    });
    fireEvent.change(screen.getByLabelText(t.materialType), {
      target: { value: adminIds.materialTypes.tile },
    });

    fireEvent.click(screen.getByLabelText(t.heatedFloor));
    const rooms = within(group(t.roomTypes));
    fireEvent.click(rooms.getByLabelText(cuts.roomTypes.BATHROOM));
    fireEvent.click(rooms.getByLabelText(cuts.roomTypes.KITCHEN));
    const choices = within(group(t.options));
    fireEvent.click(await choices.findByLabelText(engineering[0].name[lang]));
    const layers = within(group(t.layerKeys));
    fireEvent.click(await layers.findByLabelText(layerName('wall')));
    fireEvent.click(
      within(group(t.surfaceLayerKeys)).getByLabelText(layerName('finish')),
    );

    fireEvent.change(screen.getByLabelText(t.attribute), {
      target: { value: 'maxWeightKgSqm' },
    });
    expect(screen.queryByLabelText(t.equals)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(new RegExp(`^${t.maxWeight}`)), {
      target: { value: '25' },
    });
    fillTexts();
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(listUrl, {
      body: {
        key: 'tile_on_drywall',
        severity: 'HINT',
        subject: {
          surface: 'WALLS',
          categoryId: adminIds.categories.wallFinish,
          materialTypeId: adminIds.materialTypes.tile,
        },
        context: {
          heatedFloor: true,
          roomTypeCodes: ['KITCHEN', 'BATHROOM'],
          layerKeys: ['wall'],
          surfaceLayerKeys: ['finish'],
          optionIds: [engineering[0].id],
        },
        requires: { attribute: 'maxWeightKgSqm', max: 25 },
        message: {
          en: { title: 'Title', text: 'Text', suggestion: 'Suggestion' },
          uk: { title: 'Заголовок', text: 'Текст', suggestion: 'Порада' },
        },
        tag: {
          ok: { en: 'Fits', uk: 'Підходить' },
          bad: { en: 'Does not fit', uk: 'Не підходить' },
        },
        enabled: true,
      },
    });
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(toastMessages()).toContain(form.saved);
  });

  it('sends only the filled parts of an empty condition', async () => {
    post.mockResolvedValue(ok(makeAdminCompatibilityRule()));
    renderNew();
    fireEvent.change(await screen.findByLabelText(t.key), {
      target: { value: 'basic' },
    });
    fillTexts();
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(post).toHaveBeenCalled());
    const body = post.mock.calls[0][1].body;
    expect(body.subject).toEqual({ surface: 'FLOOR' });
    expect(body.context).toEqual({});
    expect(body.requires).toEqual({
      attribute: 'heatedFloorCompatible',
      equals: true,
    });
  });

  it('offers only matching categories and the layer keys of the surface', async () => {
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
    const layers = within(group(t.layerKeys));
    expect(
      await layers.findByLabelText(layerName('heating_cable')),
    ).toBeInTheDocument();
    expect(layers.queryByLabelText(layerName('wall'))).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(t.surface), {
      target: { value: 'WALLS' },
    });
    expect(await layers.findByLabelText(layerName('wall'))).toBeInTheDocument();
    expect(
      layers.queryByLabelText(layerName('heating_cable')),
    ).not.toBeInTheDocument();
  });

  it('keeps a saved layer key the templates no longer have', async () => {
    renderEdit(
      makeAdminCompatibilityRule({
        context: { layerKeys: ['removed_layer'] },
      }),
    );
    const layers = within(
      await screen.findByRole('group', { name: t.layerKeys }),
    );
    expect(await layers.findByLabelText(/^removed_layer/)).toBeChecked();
  });

  it('switches between a yes/no and a number requirement', async () => {
    renderNew();
    const attribute = await screen.findByLabelText(t.attribute);
    expect(screen.getByLabelText(t.equals)).toHaveValue('true');

    fireEvent.change(attribute, { target: { value: 'moistureResistant' } });
    fireEvent.change(screen.getByLabelText(t.equals), {
      target: { value: 'false' },
    });
    expect(screen.getByLabelText(t.equals)).toHaveValue('false');

    fireEvent.change(attribute, { target: { value: 'maxWeightKgSqm' } });
    expect(screen.queryByLabelText(t.equals)).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(new RegExp(`^${t.maxWeight}`)),
    ).toBeInTheDocument();

    fireEvent.change(attribute, { target: { value: 'heatedFloorCompatible' } });
    expect(screen.getByLabelText(t.equals)).toHaveValue('true');
  });

  it('requires a key, a limit and the message texts before saving', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(t.attribute), {
      target: { value: 'maxWeightKgSqm' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(screen.getByLabelText(t.key)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(
      screen.getByLabelText(new RegExp(`^${t.maxWeight}`)),
    ).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(named(t.messageTitle, 'uk'))).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    'messageTitle',
    'messageText',
    'messageSuggestion',
    'tagOk',
    'tagBad',
  ] as const)(
    'requires the %s in both languages before saving',
    async (key) => {
      renderNew();
      fireEvent.change(await screen.findByLabelText(t.key), {
        target: { value: 'rule_key' },
      });
      fireEvent.click(screen.getByRole('button', { name: saveName }));

      for (const language of ['en', 'uk'] as const) {
        await waitFor(() =>
          expect(
            screen.getByLabelText(named(t[key], language)),
          ).toHaveAttribute('aria-invalid', 'true'),
        );
      }
      expect(post).not.toHaveBeenCalled();
    },
  );

  it('clears a text error while typing', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(t.key), {
      target: { value: 'rule_key' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    const title = screen.getByLabelText(named(t.messageTitle, 'en'));
    await waitFor(() => expect(title).toHaveAttribute('aria-invalid', 'true'));

    fireEvent.change(title, { target: { value: 'T' } });
    await waitFor(() =>
      expect(title).not.toHaveAttribute('aria-invalid', 'true'),
    );
  });

  it('clears the limit error while typing', async () => {
    renderNew();
    fireEvent.change(await screen.findByLabelText(t.attribute), {
      target: { value: 'maxWeightKgSqm' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));
    const limit = screen.getByLabelText(new RegExp(`^${t.maxWeight}`));
    await waitFor(() => expect(limit).toHaveAttribute('aria-invalid', 'true'));

    fireEvent.change(limit, { target: { value: '20' } });
    await waitFor(() =>
      expect(limit).not.toHaveAttribute('aria-invalid', 'true'),
    );
  });

  it('marks the server translation errors on the matching fields', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(422, 'TRANSLATION_MISSING', {
          params: {
            fields: ['message.title.en', 'message.suggestion.uk', 'tag.ok.uk'],
          },
        }),
      ),
    );
    renderEdit(rule);
    fireEvent.change(await screen.findByLabelText(t.severity), {
      target: { value: 'HINT' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    for (const [key, language] of [
      ['messageTitle', 'en'],
      ['messageSuggestion', 'uk'],
      ['tagOk', 'uk'],
    ] as const) {
      await waitFor(() =>
        expect(screen.getByLabelText(named(t[key], language))).toHaveAttribute(
          'aria-invalid',
          'true',
        ),
      );
    }
  });

  it('saves edits with the revision', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue(ok(rule));
    renderEdit(rule);
    fireEvent.change(await screen.findByLabelText(t.severity), {
      target: { value: 'HINT' },
    });
    fireEvent.click(screen.getByLabelText(t.heatedFloor));
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][0]).toBe(itemUrl);
    const body = patch.mock.calls[0][1].body;
    expect(body.revision).toBe(rule.revision);
    expect(body.severity).toBe('HINT');
    expect(body.context).toEqual({ layerKeys: ['heating_cable'] });
    expect(post).not.toHaveBeenCalled();
    expect(toastMessages()).toContain(form.saved);
  });

  it('disables a rule from the form', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue(ok(rule));
    renderEdit(rule);
    fireEvent.click(await screen.findByRole('switch', { name: t.enabled }));
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body.enabled).toBe(false);
  });

  it('shows a taken key as a field error on create', async () => {
    post.mockResolvedValue(failure(makeAdminFailure(409, 'KEY_TAKEN')));
    renderNew();
    fireEvent.change(await screen.findByLabelText(t.key), {
      target: { value: 'heated-floor-covering' },
    });
    fillTexts();
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    await waitFor(() =>
      expect(screen.getByLabelText(t.key)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(screen.getAllByText(errors.KEY_TAKEN)).toHaveLength(1);

    fireEvent.change(screen.getByLabelText(t.key), {
      target: { value: 'another' },
    });
    expect(screen.getByLabelText(t.key)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('shows a taken key as a field error on a key change', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue(failure(makeAdminFailure(409, 'KEY_TAKEN')));
    renderEdit(rule);
    fireEvent.change(await screen.findByLabelText(t.key), {
      target: { value: 'tile-on-drywall-mesh' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(await screen.findByText(errors.KEY_TAKEN)).toBeVisible();
    expect(screen.getByLabelText(t.key)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('shows the conflict banner on a stale revision', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    renderEdit(rule);
    fireEvent.change(await screen.findByLabelText(t.severity), {
      target: { value: 'HINT' },
    });
    fireEvent.click(screen.getByRole('button', { name: saveName }));

    expect(
      await screen.findByRole('button', { name: form.conflict.accept }),
    ).toBeInTheDocument();
  });

  it('deletes a rule after confirmation', async () => {
    const rule = makeAdminCompatibilityRule();
    del.mockResolvedValue(ok(undefined));
    const { router } = renderEdit(rule);
    await screen.findByLabelText(t.key);

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.confirm }),
    );

    await waitFor(() =>
      expect(del).toHaveBeenCalledWith(itemUrl, {
        params: { path: { id: rule.id } },
      }),
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });

  it('keeps the rule when the deletion is cancelled', async () => {
    renderEdit(makeAdminCompatibilityRule());
    await screen.findByLabelText(t.key);

    fireEvent.click(screen.getByRole('button', { name: form.delete }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.cancel }),
    );

    expect(del).not.toHaveBeenCalled();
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
        <CompatibilityRuleForm
          ruleId={adminIds.compatibilityRules.heatedFloor}
        />
      </AdminSessionProvider>,
      { locale, url: '/admin/cuts/compatibility-rules/missing' },
    );

    expect(await screen.findByText(t.notFoundTitle)).toBeInTheDocument();
  });

  it('has no a11y violations on the new form', async () => {
    const { container } = renderNew();
    await screen.findByLabelText(t.key);
    fireEvent.change(screen.getByLabelText(t.attribute), {
      target: { value: 'maxWeightKgSqm' },
    });
    expect(await axe(container)).toHaveNoViolations();
  });
});
