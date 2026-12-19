import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import type { OptionKind } from '@/lib/admin-api/options';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import {
  makeAdminRoomType,
  makeAdminRoomTypes,
} from '@/test/fixtures/admin/catalog';
import { makeAdminCoefficients } from '@/test/fixtures/admin/coefficients';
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
import { Options } from './index';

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
const all = makeAdminOptions().items;
const [heatedFloor, airConditioner, smartHome, cleaning] = all;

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

beforeEach(() => {
  vi.clearAllMocks();
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('Options (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminOptions;
  const labels = catalogs[lang].Admin;
  const errors = catalogs[lang].Errors;
  const fieldErrors = catalogs[lang].AdminErrors.field;

  async function setup(
    kind: OptionKind = 'ENGINEERING',
    extra: { items?: typeof all; coefficientsFail?: boolean } = {},
  ) {
    const source = extra.items ?? all;
    get.mockImplementation(
      async (
        path: string,
        init?: { params?: { query?: { kind?: string } } },
      ) => {
        if (path === '/api/v1/admin/options') {
          const requested = init?.params?.query?.kind;
          return {
            data: { items: source.filter((item) => item.kind === requested) },
            response: { status: 200 },
          };
        }
        if (path === '/api/v1/admin/room-types') {
          return { data: makeAdminRoomTypes(), response: { status: 200 } };
        }
        if (path === '/api/v1/admin/pricing/coefficients') {
          if (extra.coefficientsFail) {
            return failure({ status: 500, body: { error: { code: 'X' } } });
          }
          return { data: makeAdminCoefficients(), response: { status: 200 } };
        }
        return { data: makeAdminMe(), response: { status: 200 } };
      },
    );
    const view = renderWithProviders(
      <AdminSessionProvider>
        <Options kind={kind} />
      </AdminSessionProvider>,
      { locale, url: '/admin/engineering/options' },
    );
    await screen.findByText(
      (kind === 'ENGINEERING' ? airConditioner : smartHome).name[lang],
    );
    return view;
  }

  const openCreate = async () => {
    fireEvent.click(screen.getByRole('button', { name: t.add }));
    return screen.findByRole('dialog');
  };
  const openEdit = async (item: (typeof all)[number]) => {
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.edit, { name: item.name[lang] }),
      }),
    );
    return screen.findByRole('dialog');
  };
  const nameField = (dialog: HTMLElement, code: 'en' | 'uk') =>
    within(dialog).getByLabelText(
      `${t.name} (${labels.fields.languages[code]})`,
    );
  const fillNames = (dialog: HTMLElement) => {
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Alarm' } });
    fireEvent.change(nameField(dialog, 'uk'), {
      target: { value: 'Сигналізація' },
    });
  };
  const save = (dialog: HTMLElement) =>
    fireEvent.click(
      within(dialog).getByRole('button', { name: labels.form.save }),
    );
  const setUnit = (dialog: HTMLElement, unit: string) =>
    fireEvent.change(within(dialog).getByLabelText(t.unit), {
      target: { value: unit },
    });
  const setPrice = (dialog: HTMLElement, value: string) =>
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value },
    });
  const setBounds = (dialog: HTMLElement, min: string, max: string) => {
    fireEvent.change(within(dialog).getByLabelText(t.quantity.min), {
      target: { value: min },
    });
    fireEvent.change(within(dialog).getByLabelText(t.quantity.max), {
      target: { value: max },
    });
  };
  const roomTypeName = (code: Parameters<typeof makeAdminRoomType>[0]) =>
    makeAdminRoomType(code).name[lang];

  it('renders the engineering options and has no a11y violations', async () => {
    const { container } = await setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.titles.ENGINEERING,
    );
    expect(screen.getByText(heatedFloor.name[lang])).toBeInTheDocument();
    expect(screen.queryByText(smartHome.name[lang])).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('lists only additional options on the additional page', async () => {
    await setup('ADDITIONAL');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.titles.ADDITIONAL,
    );
    expect(screen.getByText(cleaning.name[lang])).toBeInTheDocument();
    expect(screen.queryByText(heatedFloor.name[lang])).not.toBeInTheDocument();
    const optionCalls = get.mock.calls.filter(
      ([path]) => path === '/api/v1/admin/options',
    );
    expect(optionCalls.length).toBeGreaterThan(0);
    for (const [, init] of optionCalls) {
      expect(init.params.query).toEqual({ kind: 'ADDITIONAL' });
    }
  });

  it('shows whether an option applies to rooms or to the whole object', async () => {
    await setup('ADDITIONAL');
    expect(screen.getAllByText(t.applies.project).length).toBeGreaterThan(0);
    expect(screen.getAllByText(t.applies.room).length).toBeGreaterThan(0);
  });

  it('sends a per-piece option with a fixed price and bounds', async () => {
    post.mockResolvedValue({ data: airConditioner, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PIECE');
    setPrice(dialog, '125.50');
    setBounds(dialog, '1', '3');
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/v1/admin/options', {
      body: {
        kind: 'ENGINEERING',
        name: { en: 'Alarm', uk: 'Сигналізація' },
        description: { en: '', uk: '' },
        priceCents: 12550,
        confirmZeroPrice: false,
        unit: 'PIECE',
        minQuantity: 1,
        maxQuantity: 3,
        roomTypeIds: [],
        priceCoefficientKeys: [],
        scopes: ['FULL', 'PARTIAL'],
      },
    });
  });

  it('requires quantity bounds for a per-piece option', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PIECE');
    setPrice(dialog, '10');
    save(dialog);

    expect(
      await within(dialog).findAllByText(errors.QUANTITY_BOUNDS_REQUIRED),
    ).toHaveLength(2);
    expect(post).not.toHaveBeenCalled();
  });

  it('shows an error at the maximum when the minimum is larger', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PIECE');
    setPrice(dialog, '10');
    setBounds(dialog, '5', '2');
    save(dialog);

    const text = message(fieldErrors.TOO_SMALL, { min: 5 });
    expect(await within(dialog).findByText(text)).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(t.quantity.max),
    ).toHaveAccessibleDescription(text);
    expect(post).not.toHaveBeenCalled();
  });

  it('shows a server QUANTITY_BOUNDS_REQUIRED error at both bound fields', async () => {
    patch.mockResolvedValue(failure(adminErrors.quantityBoundsRequired()));
    await setup();
    const dialog = await openEdit(airConditioner);
    setBounds(dialog, '2', '4');
    save(dialog);

    expect(
      await within(dialog).findAllByText(errors.QUANTITY_BOUNDS_REQUIRED),
    ).toHaveLength(2);
    expect(patch).toHaveBeenCalled();
  });

  it('shows a server PRICE_REQUIRED error at the price field', async () => {
    patch.mockResolvedValue(failure(adminErrors.priceRequired()));
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(nameField(dialog, 'en'), {
      target: { value: 'Air conditioner 2' },
    });
    save(dialog);

    expect(
      await within(dialog).findByText(errors.PRICE_REQUIRED),
    ).toBeInTheDocument();
    expect(patch).toHaveBeenCalled();
  });

  it('requires a price when the price is fixed', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    save(dialog);

    expect(
      await within(dialog).findByText(errors.PRICE_REQUIRED),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('omits quantity bounds for units other than per piece', async () => {
    post.mockResolvedValue({ data: smartHome, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PROJECT');
    setPrice(dialog, '10');
    expect(
      within(dialog).queryByLabelText(t.quantity.min),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText(t.quantity.max),
    ).not.toBeInTheDocument();
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    const body = post.mock.calls[0][1].body;
    expect(body).not.toHaveProperty('minQuantity');
    expect(body).not.toHaveProperty('maxQuantity');
  });

  it('offers room types only for per-room units and sends none otherwise', async () => {
    post.mockResolvedValue({ data: smartHome, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '10');
    setUnit(dialog, 'PROJECT');
    expect(
      within(dialog).queryByRole('group', { name: t.roomTypes.label }),
    ).not.toBeInTheDocument();

    setUnit(dialog, 'ROOM');
    const bathroom = await within(dialog).findByLabelText(
      roomTypeName('BATHROOM'),
    );
    expect(
      within(dialog).getByRole('group', { name: t.roomTypes.label }),
    ).toBeInTheDocument();
    fireEvent.click(bathroom);
    setUnit(dialog, 'ROOM_SQM');
    expect(
      within(dialog).getByLabelText(roomTypeName('BATHROOM')),
    ).toBeChecked();

    setUnit(dialog, 'PROJECT');
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body.roomTypeIds).toEqual([]);
  });

  it('sends the chosen room types for a per-room unit', async () => {
    post.mockResolvedValue({ data: cleaning, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '10');
    setUnit(dialog, 'ROOM_SQM');
    fireEvent.click(
      await within(dialog).findByLabelText(roomTypeName('BATHROOM')),
    );
    fireEvent.click(within(dialog).getByLabelText(roomTypeName('KITCHEN')));
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body.roomTypeIds).toEqual([
      adminIds.roomTypes.KITCHEN,
      adminIds.roomTypes.BATHROOM,
    ]);
  });

  it('requires at least one renovation scope and sends the chosen ones', async () => {
    post.mockResolvedValue({ data: smartHome, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '10');
    expect(within(dialog).getByLabelText(t.scopes.FULL)).toBeChecked();
    expect(within(dialog).getByLabelText(t.scopes.PARTIAL)).toBeChecked();
    fireEvent.click(within(dialog).getByLabelText(t.scopes.FULL));
    fireEvent.click(within(dialog).getByLabelText(t.scopes.PARTIAL));
    save(dialog);

    expect(
      await within(dialog).findByText(message(fieldErrors.TOO_FEW, { min: 1 })),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByLabelText(t.scopes.PARTIAL));
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body.scopes).toEqual(['PARTIAL']);
  });

  it('sends a null price and coefficient keys when priced by coefficients', async () => {
    post.mockResolvedValue({ data: cleaning, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'ROOM_SQM');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    expect(
      within(dialog).queryByLabelText(new RegExp(t.price)),
    ).not.toBeInTheDocument();
    fireEvent.change(await within(dialog).findByLabelText(t.addCoefficient), {
      target: { value: 'labor_per_sqm' },
    });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body).toMatchObject({
      priceCents: null,
      priceCoefficientKeys: ['labor_per_sqm'],
      unit: 'ROOM_SQM',
      roomTypeIds: [],
    });
  });

  it('requires a coefficient when priced by coefficients', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    save(dialog);

    expect(
      await within(dialog).findByText(errors.PRICE_REQUIRED),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('clears the coefficient keys when switching back to a fixed price', async () => {
    patch.mockResolvedValue({ data: cleaning, response: { status: 200 } });
    await setup('ADDITIONAL');
    const dialog = await openEdit(cleaning);
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.fixed }),
    );
    setPrice(dialog, '4');
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0][1].body).toMatchObject({
      priceCents: 400,
      priceCoefficientKeys: [],
    });
  });

  it('asks to confirm a zero price before saving', async () => {
    post.mockResolvedValue({ data: smartHome, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '0');
    save(dialog);

    const confirm = await screen.findByRole('dialog', {
      name: t.zeroPrice.title,
    });
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(
      within(confirm).getByRole('button', { name: t.zeroPrice.confirm }),
    );

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body).toMatchObject({
      priceCents: 0,
      confirmZeroPrice: true,
    });
  });

  it('switches a per-piece option to per project and clears the bounds', async () => {
    patch.mockResolvedValue({
      data: airConditioner,
      response: { status: 200 },
    });
    await setup();
    const dialog = await openEdit(airConditioner);
    setUnit(dialog, 'PROJECT');
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch).toHaveBeenCalledWith('/api/v1/admin/options/{id}', {
      params: { path: { id: airConditioner.id } },
      body: {
        name: airConditioner.name,
        description: airConditioner.description,
        confirmZeroPrice: false,
        unit: 'PROJECT',
        minQuantity: null,
        maxQuantity: null,
        roomTypeIds: [],
        priceCoefficientKeys: [],
        scopes: ['FULL'],
        revision: airConditioner.revision,
      },
    });
  });

  it('reuses the patched revision when the status change fails after the patch', async () => {
    patch.mockResolvedValue({
      data: { ...smartHome, revision: 'rev-2' },
      response: { status: 200 },
    });
    post
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...smartHome, revision: 'rev-3', status: 'PUBLISHED' },
        response: { status: 200 },
      });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'AC 2' } });
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'PUBLISHED' },
    });
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: labels.form.save }),
      ).toBeEnabled(),
    );
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(patch).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[1][1].body).toEqual({
      status: 'PUBLISHED',
      revision: 'rev-2',
    });
  });

  it('patches with the patched revision when values change after a failed status change', async () => {
    patch.mockResolvedValue({
      data: { ...smartHome, revision: 'rev-2' },
      response: { status: 200 },
    });
    post
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...smartHome, revision: 'rev-4', status: 'PUBLISHED' },
        response: { status: 200 },
      });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'AC 2' } });
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'PUBLISHED' },
    });
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: labels.form.save }),
      ).toBeEnabled(),
    );
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'AC 3' } });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch.mock.calls[1][1].body.revision).toBe('rev-2');
    expect(post.mock.calls[1][1].body.revision).toBe('rev-2');
  });

  it('does not keep a stale price error after switching the price source back', async () => {
    post.mockResolvedValue({ data: smartHome, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '1.2.3');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.fixed }),
    );
    setPrice(dialog, '12.00');
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body.priceCents).toBe(1200);
  });

  it('keeps the status of a protected option editable while the saved status is a draft', async () => {
    const draft = { ...heatedFloor, status: 'DRAFT' as const };
    await setup('ENGINEERING', {
      items: all.map((item) => (item.id === draft.id ? draft : item)),
    });
    const dialog = await openEdit(draft);
    const status = within(dialog).getByLabelText(t.status);
    fireEvent.change(status, { target: { value: 'PUBLISHED' } });
    expect(status).toBeEnabled();
  });

  it('validates the piece quantity bounds between 1 and 100', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PIECE');
    setPrice(dialog, '10');
    expect(within(dialog).getByLabelText(t.quantity.min)).toHaveAttribute(
      'min',
      '1',
    );
    expect(within(dialog).getByLabelText(t.quantity.max)).toHaveAttribute(
      'max',
      '100',
    );
    setBounds(dialog, '0', '500');
    save(dialog);

    expect(
      await within(dialog).findByText(
        message(fieldErrors.TOO_SMALL, { min: 1 }),
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(message(fieldErrors.TOO_BIG, { max: 100 })),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('shows an error when the coefficients fail to load', async () => {
    await setup('ENGINEERING', { coefficientsFail: true });
    const dialog = await openCreate();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    expect(
      await within(dialog).findByText(t.coefficientsFailed),
    ).toBeInTheDocument();
  });

  it('locks the protected option in the list and explains why', async () => {
    await setup();
    const remove = screen.getByRole('button', {
      name: message(t.delete, { name: heatedFloor.name[lang] }),
    });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription(t.protectedNote);
    const toggle = screen.getByRole('switch', {
      name: message(t.activeToggle, { name: heatedFloor.name[lang] }),
    });
    expect(toggle).toBeChecked();
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAccessibleDescription(t.protectedNote);
    expect(screen.getByText(t.protectedNote)).toBeVisible();
  });

  it('locks the unit and status of the protected option in the form', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    const unit = within(dialog).getByLabelText(t.unit);
    expect(unit).toBeDisabled();
    expect(unit).toHaveAccessibleDescription(t.unitLockedHint);
    expect(within(dialog).getByLabelText(t.status)).toBeDisabled();
  });

  it('does not send kind or unit when saving the protected option', async () => {
    patch.mockResolvedValue({ data: heatedFloor, response: { status: 200 } });
    await setup();
    const dialog = await openEdit(heatedFloor);
    fireEvent.change(nameField(dialog, 'en'), {
      target: { value: 'Heated floor 2' },
    });
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    const body = patch.mock.calls[0][1].body;
    expect(body).not.toHaveProperty('kind');
    expect(body).not.toHaveProperty('unit');
    expect(body.priceCents).toBeNull();
    expect(body.priceCoefficientKeys).toEqual(['heated_floor_per_sqm']);
  });

  it('sends kind and the new order when an option is moved with the keyboard', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    await setup();
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.list.moveDown, { name: heatedFloor.name[lang] }),
      }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][0]).toBe('/api/v1/admin/options/order');
    expect(put.mock.calls[0][1]).toEqual({
      body: {
        kind: 'ENGINEERING',
        ids: [adminIds.options.airConditioner, adminIds.options.heatedFloor],
      },
    });
  });

  it('shows when each option was last changed', async () => {
    await setup();
    const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(
      new Date(airConditioner.updatedAt),
    );
    expect(
      screen.getAllByText(message(t.updatedOn, { date })).length,
    ).toBeGreaterThan(0);
  });

  it('says a saved price change applies to new calculations', async () => {
    patch.mockResolvedValue({
      data: airConditioner,
      response: { status: 200 },
    });
    await setup();
    const dialog = await openEdit(airConditioner);
    setPrice(dialog, '900');
    save(dialog);

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('keeps the plain saved toast when only the name changes', async () => {
    patch.mockResolvedValue({
      data: airConditioner,
      response: { status: 200 },
    });
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Split' } });
    save(dialog);

    await waitFor(() => expect(toastMessages()).toContain(labels.form.saved));
    expect(toastMessages()).not.toContain(labels.form.savedCost);
  });

  it('says a created option applies to new calculations', async () => {
    post.mockResolvedValue({ data: airConditioner, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setPrice(dialog, '10');
    save(dialog);

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('says a status toggle applies to new calculations', async () => {
    post.mockResolvedValue({
      data: { ...airConditioner, status: 'ARCHIVED' },
      response: { status: 200 },
    });
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: airConditioner.name[lang] }),
      }),
    );

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('says a delete applies to new calculations', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    await setup();
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.delete, { name: airConditioner.name[lang] }),
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t.deleteDialog.title,
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.deleteDialog.confirm }),
    );

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('is not dirty after switching a fixed price to coefficients and back', async () => {
    await setup();
    const dialog = await openEdit(airConditioner);
    const saveButton = within(dialog).getByRole('button', {
      name: labels.form.save,
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    fireEvent.change(await within(dialog).findByLabelText(t.addCoefficient), {
      target: { value: 'labor_per_sqm' },
    });
    expect(saveButton).toBeEnabled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.fixed }),
    );
    expect(saveButton).toBeDisabled();
  });

  it('is not dirty after switching coefficients to a fixed price and back', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    const saveButton = within(dialog).getByRole('button', {
      name: labels.form.save,
    });
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.fixed }),
    );
    setPrice(dialog, '5');
    expect(saveButton).toBeEnabled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );
    expect(saveButton).toBeDisabled();
  });

  it('toggles the status of an option', async () => {
    post.mockResolvedValue({
      data: { ...airConditioner, status: 'ARCHIVED' },
      response: { status: 200 },
    });
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: airConditioner.name[lang] }),
      }),
    );

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/v1/admin/options/{id}/status', {
      params: { path: { id: airConditioner.id } },
      body: { status: 'ARCHIVED', revision: airConditioner.revision },
    });
  });

  it('deletes an option after confirmation', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    await setup();
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.delete, { name: airConditioner.name[lang] }),
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t.deleteDialog.title,
    });
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.deleteDialog.confirm }),
    );

    await waitFor(() => expect(del).toHaveBeenCalled());
    expect(del).toHaveBeenCalledWith('/api/v1/admin/options/{id}', {
      params: { path: { id: airConditioner.id } },
    });
  });

  it('sends the status change after accepting a newer version with a different status', async () => {
    patch.mockResolvedValueOnce(failure(adminErrors.staleRevision()));
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    const latest = { ...smartHome, status: 'PUBLISHED', revision: 'rev-9' };
    const base = get.getMockImplementation() as (
      path: string,
      init?: unknown,
    ) => Promise<unknown>;
    get.mockImplementation(async (path: string, init?: unknown) =>
      path === '/api/v1/admin/options/{id}'
        ? { data: latest, response: { status: 200 } }
        : base(path, init),
    );
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Kit 2' } });
    save(dialog);
    fireEvent.click(
      await within(dialog).findByRole('button', {
        name: labels.form.conflict.accept,
      }),
    );
    patch.mockResolvedValue({ data: latest, response: { status: 200 } });
    post.mockResolvedValue({
      data: { ...latest, status: 'DRAFT', revision: 'rev-10' },
      response: { status: 200 },
    });
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'DRAFT' },
    });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body).toEqual({
      status: 'DRAFT',
      revision: 'rev-9',
    });
  });

  it('shows a server error on a field hidden by the unit in the banner', async () => {
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(400, 'VALIDATION_FAILED', {
          fields: [
            { path: 'minQuantity', code: 'TOO_SMALL', params: { min: 1 } },
          ],
        }),
      ),
    );
    await setup('ADDITIONAL');
    const dialog = await openEdit(cleaning);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Clean 2' } });
    save(dialog);

    expect(
      await within(dialog).findByText(catalogs[lang].AdminErrors.validation),
    ).toBeInTheDocument();
  });

  it('shows only the bound error when a bound is out of range and min exceeds max', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    setUnit(dialog, 'PIECE');
    setPrice(dialog, '10');
    setBounds(dialog, '150', '50');
    save(dialog);

    expect(
      await within(dialog).findByText(
        message(fieldErrors.TOO_BIG, { max: 100 }),
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText(message(fieldErrors.TOO_SMALL, { min: 150 })),
    ).not.toBeInTheDocument();
  });

  it('does not ask to confirm a zero price that was not changed', async () => {
    patch.mockResolvedValue({
      data: { ...smartHome, priceCents: 0, revision: 'rev-2' },
      response: { status: 200 },
    });
    await setup('ADDITIONAL', {
      items: all.map((item) =>
        item.id === smartHome.id ? { ...item, priceCents: 0 } : item,
      ),
    });
    const dialog = await openEdit(smartHome);
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.description} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Hub, sensors and a siren.' } },
    );
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(
      screen.queryByRole('dialog', { name: t.zeroPrice.title }),
    ).not.toBeInTheDocument();
    expect(patch.mock.calls[0][1].body).not.toHaveProperty('priceCents');
  });

  const fieldDescription = (dialog: HTMLElement, code: 'en' | 'uk') =>
    within(dialog).getByLabelText(
      `${t.description} (${labels.fields.languages[code]})`,
    );
  const statusSelect = (dialog: HTMLElement) =>
    within(dialog).getByLabelText(t.status);
  const saveButton = (dialog: HTMLElement) =>
    within(dialog).getByRole('button', { name: labels.form.save });
  const confirmZero = async () =>
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: t.zeroPrice.title }),
      ).getByRole('button', { name: t.zeroPrice.confirm }),
    );

  it('sends the restored price after a partial save left another price on the server', async () => {
    patch
      .mockResolvedValueOnce({
        data: { ...smartHome, priceCents: 0, revision: 'rev-2' },
        response: { status: 200 },
      })
      .mockResolvedValueOnce({
        data: { ...smartHome, revision: 'rev-3' },
        response: { status: 200 },
      });
    post
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...smartHome, status: 'PUBLISHED', revision: 'rev-4' },
        response: { status: 200 },
      });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    setPrice(dialog, '0');
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);
    await confirmZero();
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    setPrice(dialog, '1200');
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch.mock.calls[1][1].body.priceCents).toBe(120000);
  });

  it('does not ask to confirm a zero price again when only the status is left to retry', async () => {
    patch.mockResolvedValue({
      data: { ...smartHome, priceCents: 0, revision: 'rev-2' },
      response: { status: 200 },
    });
    post
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...smartHome, status: 'PUBLISHED', revision: 'rev-3' },
        response: { status: 200 },
      });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    setPrice(dialog, '0');
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);
    await confirmZero();
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByRole('dialog', { name: t.zeroPrice.title }),
    ).not.toBeInTheDocument();
    expect(patch).toHaveBeenCalledTimes(1);
  });

  it('sends the price when saving over a revealed conflict that changed it', async () => {
    const latest = { ...smartHome, priceCents: 70000, revision: 'rev-9' };
    patch
      .mockResolvedValueOnce(failure(adminErrors.staleRevision()))
      .mockResolvedValueOnce({
        data: { ...smartHome, revision: 'rev-10' },
        response: { status: 200 },
      });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    const base = get.getMockImplementation() as (
      path: string,
      init?: unknown,
    ) => Promise<unknown>;
    get.mockImplementation(async (path: string, init?: unknown) =>
      path === '/api/v1/admin/options/{id}'
        ? { data: latest, response: { status: 200 } }
        : base(path, init),
    );
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Kit 2' } });
    save(dialog);
    fireEvent.click(
      await within(dialog).findByRole('button', {
        name: labels.form.conflict.show,
      }),
    );
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(patch.mock.calls[1][1].body).toMatchObject({
      priceCents: 120000,
      revision: 'rev-9',
    });
  });

  it('drops the revealed conflict once the patch went through and the status change failed', async () => {
    const latest = { ...smartHome, revision: 'rev-9' };
    patch
      .mockResolvedValueOnce(failure(adminErrors.staleRevision()))
      .mockResolvedValueOnce({
        data: { ...latest, revision: 'rev-10' },
        response: { status: 200 },
      });
    post.mockResolvedValue(failure(adminErrors.translationMissing()));
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    const base = get.getMockImplementation() as (
      path: string,
      init?: unknown,
    ) => Promise<unknown>;
    get.mockImplementation(async (path: string, init?: unknown) =>
      path === '/api/v1/admin/options/{id}'
        ? { data: latest, response: { status: 200 } }
        : base(path, init),
    );
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Kit 2' } });
    save(dialog);
    fireEvent.click(
      await within(dialog).findByRole('button', {
        name: labels.form.conflict.show,
      }),
    );
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'PUBLISHED' },
    });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        within(dialog).queryByRole('button', {
          name: labels.form.conflict.accept,
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it('is not dirty after unchecking and re-checking a room type', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    const kitchen = await within(dialog).findByLabelText(
      roomTypeName('KITCHEN'),
    );
    const saveButton = within(dialog).getByRole('button', {
      name: labels.form.save,
    });
    expect(saveButton).toBeDisabled();
    fireEvent.click(kitchen);
    expect(saveButton).toBeEnabled();
    fireEvent.click(kitchen);
    expect(saveButton).toBeDisabled();
  });

  it('is not dirty after removing and re-adding a coefficient', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    const saveButton = within(dialog).getByRole('button', {
      name: labels.form.save,
    });
    fireEvent.change(await within(dialog).findByLabelText(t.addCoefficient), {
      target: { value: 'labor_per_sqm' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(message(t.coefficient, { number: 1 })),
      { target: { value: '' } },
    );
    fireEvent.change(within(dialog).getByLabelText(t.addCoefficient), {
      target: { value: 'heated_floor_per_sqm' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(message(t.coefficient, { number: 1 })),
      { target: { value: '' } },
    );
    expect(saveButton).toBeDisabled();
  });

  it('appends a coefficient without reordering the rows already shown', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    fireEvent.change(await within(dialog).findByLabelText(t.addCoefficient), {
      target: { value: 'labor_per_sqm' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(message(t.coefficient, { number: 1 })),
      { target: { value: '' } },
    );
    fireEvent.change(within(dialog).getByLabelText(t.addCoefficient), {
      target: { value: 'heated_floor_per_sqm' },
    });

    const rows = [1, 2].map(
      (number) =>
        (
          within(dialog).getByLabelText(
            message(t.coefficient, { number }),
          ) as HTMLSelectElement
        ).value,
    );
    expect(rows).toEqual(['labor_per_sqm', 'heated_floor_per_sqm']);
  });

  it('is not dirty when hidden quantity bounds are left behind', async () => {
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    setUnit(dialog, 'PIECE');
    setBounds(dialog, '2', '9');
    expect(saveButton(dialog)).toBeEnabled();
    setUnit(dialog, 'PROJECT');

    expect(within(dialog).getByText(labels.form.clean)).toBeInTheDocument();
    expect(saveButton(dialog)).toBeDisabled();
  });

  it('is not dirty when a hidden fixed price is left behind', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.fixed }),
    );
    setPrice(dialog, '500');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.priceSource.coefficients }),
    );

    expect(saveButton(dialog)).toBeDisabled();
  });

  it('says the cost applies to new calculations when the status step saved before a failed patch', async () => {
    post.mockResolvedValue({
      data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    patch
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      });
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(fieldDescription(dialog, 'uk'), { target: { value: '' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    expect(toastMessages()).toEqual([]);
    save(dialog);

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('reports the saved cost change when the patch conflicts, then reports only its own steps', async () => {
    const archived = {
      ...airConditioner,
      status: 'ARCHIVED',
      revision: 'rev-2',
    };
    post.mockResolvedValueOnce({ data: archived, response: { status: 200 } });
    patch.mockResolvedValueOnce(failure(adminErrors.staleRevision()));
    await setup();
    const dialog = await openEdit(airConditioner);
    const latest = { ...archived, revision: 'rev-9' };
    const base = get.getMockImplementation() as (
      path: string,
      init?: unknown,
    ) => Promise<unknown>;
    get.mockImplementation(async (path: string, init?: unknown) =>
      path === '/api/v1/admin/options/{id}'
        ? { data: latest, response: { status: 200 } }
        : base(path, init),
    );
    setPrice(dialog, '900');
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);
    fireEvent.click(
      await within(dialog).findByRole('button', {
        name: labels.form.conflict.accept,
      }),
    );
    expect(
      toastMessages().filter((text) => text === labels.form.savedPartial),
    ).toHaveLength(1);

    for (const { id } of useToasts.getState().items) toast.dismiss(id);
    patch.mockResolvedValue({
      data: { ...latest, revision: 'rev-10' },
      response: { status: 200 },
    });
    fireEvent.change(fieldDescription(dialog, 'en'), {
      target: { value: 'Quiet cooling' },
    });
    save(dialog);

    await waitFor(() => expect(toastMessages()).toContain(labels.form.saved));
    expect(toastMessages()).not.toContain(labels.form.savedCost);
    expect(toastMessages()).not.toContain(labels.form.savedPartial);
  });

  it('keeps the plain toast when a retry saves only non-cost fields after a failed status change', async () => {
    patch.mockResolvedValue({
      data: { ...airConditioner, revision: 'rev-2' },
      response: { status: 200 },
    });
    post.mockResolvedValue(failure(adminErrors.translationMissing()));
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Split' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);

    await waitFor(() => expect(toastMessages()).toContain(labels.form.saved));
    expect(toastMessages()).not.toContain(labels.form.savedCost);
  });

  it('keeps focus on the coefficient select after choosing a coefficient', async () => {
    await setup();
    const dialog = await openEdit(heatedFloor);
    const select = await within(dialog).findByLabelText(t.addCoefficient);
    select.focus();
    fireEvent.change(select, { target: { value: 'labor_per_sqm' } });

    const chosen = within(dialog).getByLabelText(
      message(t.coefficient, { number: 2 }),
    );
    expect(chosen).toBe(select);
    expect(chosen).toHaveFocus();
    expect(within(dialog).getByLabelText(t.addCoefficient)).toBeInTheDocument();
  });

  it('changes the status before patching when unpublishing', async () => {
    const order: string[] = [];
    post.mockImplementation(async () => {
      order.push('status');
      return {
        data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-2' },
        response: { status: 200 },
      };
    });
    patch.mockImplementation(async () => {
      order.push('patch');
      return {
        data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      };
    });
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(fieldDescription(dialog, 'uk'), { target: { value: '' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(order).toEqual(['status', 'patch']);
    expect(post.mock.calls[0][1].body).toEqual({
      status: 'ARCHIVED',
      revision: airConditioner.revision,
    });
    expect(patch.mock.calls[0][1].body.revision).toBe('rev-2');
  });

  it('does not repeat the status change when the patch fails after unpublishing', async () => {
    post.mockResolvedValue({
      data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    patch
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      });
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(fieldDescription(dialog, 'uk'), { target: { value: '' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(post).toHaveBeenCalledTimes(1);
    expect(patch.mock.calls[1][1].body.revision).toBe('rev-2');
  });

  it('skips the patch when only the status changes', async () => {
    post.mockResolvedValue({
      data: { ...airConditioner, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    await setup();
    const dialog = await openEdit(airConditioner);
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(patch).not.toHaveBeenCalled();
  });

  it('patches before changing the status when publishing', async () => {
    const order: string[] = [];
    patch.mockImplementation(async () => {
      order.push('patch');
      return {
        data: { ...smartHome, revision: 'rev-2' },
        response: { status: 200 },
      };
    });
    post.mockImplementation(async () => {
      order.push('status');
      return {
        data: { ...smartHome, status: 'PUBLISHED', revision: 'rev-3' },
        response: { status: 200 },
      };
    });
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    fireEvent.change(fieldDescription(dialog, 'uk'), {
      target: { value: 'Хаб і датчики.' },
    });
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(order).toEqual(['patch', 'status']);
    expect(post.mock.calls[0][1].body.revision).toBe('rev-2');
  });

  it('marks the description as required only while the status is published', async () => {
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    expect(
      within(dialog).queryByText(labels.fields.requiredForPublish),
    ).not.toBeInTheDocument();
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });

    expect(
      within(dialog).getAllByText(labels.fields.requiredForPublish),
    ).toHaveLength(1);
  });

  it('counts the fields saved by a partial save as saved', async () => {
    patch.mockResolvedValue({
      data: { ...smartHome, revision: 'rev-2' },
      response: { status: 200 },
    });
    post.mockResolvedValue(failure(adminErrors.translationMissing()));
    await setup('ADDITIONAL');
    const dialog = await openEdit(smartHome);
    fireEvent.change(nameField(dialog, 'en'), { target: { value: 'Kit 2' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    fireEvent.change(statusSelect(dialog), { target: { value: 'DRAFT' } });

    expect(within(dialog).getByText(labels.form.clean)).toBeInTheDocument();
  });

  it('disables reordering and editing while a status change is in flight', async () => {
    post.mockReturnValue(new Promise(() => {}));
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: airConditioner.name[lang] }),
      }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: message(t.edit, { name: airConditioner.name[lang] }),
        }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole('button', {
        name: message(t.list.moveDown, { name: heatedFloor.name[lang] }),
      }),
    ).toBeDisabled();
  });
});
