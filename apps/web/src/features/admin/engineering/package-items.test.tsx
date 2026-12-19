import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminPackageItems } from '@/test/fixtures/admin/engineering';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { PackageItems } from './index';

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
const list = makeAdminPackageItems();
const [wiring, plumbing, ventilation] = list.items;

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

describe.each(forEachLocale)('PackageItems (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminEngineering;
  const labels = catalogs[lang].Admin;

  async function setup() {
    get.mockImplementation(async (path: string) =>
      path.includes('package-items')
        ? { data: list, response: { status: 200 } }
        : { data: makeAdminMe(), response: { status: 200 } },
    );
    const view = renderWithProviders(
      <AdminSessionProvider>
        <PackageItems />
      </AdminSessionProvider>,
      { locale, url: '/admin/engineering/package' },
    );
    await screen.findByText(wiring.name[lang]);
    return view;
  }

  const openCreate = async () => {
    fireEvent.click(screen.getByRole('button', { name: t.add }));
    return screen.findByRole('dialog');
  };
  const openEdit = async (item: (typeof list.items)[number]) => {
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.edit, { name: item.name[lang] }),
      }),
    );
    return screen.findByRole('dialog');
  };
  const fillNames = (dialog: HTMLElement) => {
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Heating' } },
    );
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.uk})`,
      ),
      { target: { value: 'Опалення' } },
    );
  };
  const save = (dialog: HTMLElement) =>
    fireEvent.click(
      within(dialog).getByRole('button', { name: labels.form.save }),
    );

  it('renders the items and has no a11y violations', async () => {
    const { container } = await setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t.title,
    );
    expect(screen.getByText(plumbing.name[lang])).toBeInTheDocument();
    expect(screen.getByText(ventilation.name[lang])).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('disables price and unit when the item is included and omits them', async () => {
    post.mockResolvedValue({ data: wiring, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    const price = within(dialog).getByLabelText(new RegExp(t.price));
    const unit = within(dialog).getByLabelText(t.unit);
    expect(price).toBeEnabled();
    fireEvent.change(price, { target: { value: '12.50' } });
    fireEvent.click(within(dialog).getByLabelText(t.includedInBase));
    expect(price).toBeDisabled();
    expect(unit).toBeDisabled();
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items',
      {
        body: {
          name: { en: 'Heating', uk: 'Опалення' },
          description: { en: '', uk: '' },
          includedInBase: true,
        },
      },
    );
  });

  it('sends price and unit when the item is not included', async () => {
    post.mockResolvedValue({ data: ventilation, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value: '12.50' },
    });
    fireEvent.change(within(dialog).getByLabelText(t.unit), {
      target: { value: 'ROOM' },
    });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].body).toEqual({
      name: { en: 'Heating', uk: 'Опалення' },
      description: { en: '', uk: '' },
      includedInBase: false,
      priceCents: 1250,
      unit: 'ROOM',
    });
  });

  it('requires a price when the item is not included', async () => {
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    save(dialog);

    expect(
      await within(dialog).findByText(catalogs[lang].Errors.PRICE_REQUIRED),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('shows a server PRICE_REQUIRED error at the price field', async () => {
    patch.mockResolvedValue(failure(adminErrors.priceRequired()));
    await setup();
    const dialog = await openEdit(ventilation);
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Ventilation 2' } },
    );
    save(dialog);

    expect(
      await within(dialog).findByText(catalogs[lang].Errors.PRICE_REQUIRED),
    ).toBeInTheDocument();
    expect(patch).toHaveBeenCalled();
  });

  it('reuses the patched revision when the status change fails after the patch', async () => {
    patch.mockResolvedValue({
      data: { ...ventilation, revision: 'rev-2' },
      response: { status: 200 },
    });
    post
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...ventilation, revision: 'rev-3', status: 'ARCHIVED' },
        response: { status: 200 },
      });
    await setup();
    const dialog = await openEdit(ventilation);
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Ventilation 2' } },
    );
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'ARCHIVED' },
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
      status: 'ARCHIVED',
      revision: 'rev-2',
    });
  });

  const descriptionField = (dialog: HTMLElement, code: 'en' | 'uk') =>
    within(dialog).getByLabelText(
      `${t.description} (${labels.fields.languages[code]})`,
    );
  const statusSelect = (dialog: HTMLElement) =>
    within(dialog).getByLabelText(t.status);
  const saveButton = (dialog: HTMLElement) =>
    within(dialog).getByRole('button', { name: labels.form.save });

  it('changes the status before patching when unpublishing', async () => {
    const order: string[] = [];
    post.mockImplementation(async () => {
      order.push('status');
      return {
        data: { ...wiring, status: 'ARCHIVED', revision: 'rev-2' },
        response: { status: 200 },
      };
    });
    patch.mockImplementation(async () => {
      order.push('patch');
      return {
        data: { ...wiring, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      };
    });
    await setup();
    const dialog = await openEdit(wiring);
    fireEvent.change(descriptionField(dialog, 'uk'), { target: { value: '' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(order).toEqual(['status', 'patch']);
    expect(post.mock.calls[0][1].body).toEqual({
      status: 'ARCHIVED',
      revision: wiring.revision,
    });
    expect(patch.mock.calls[0][1].body.revision).toBe('rev-2');
  });

  it('does not repeat the status change when the patch fails after unpublishing', async () => {
    post.mockResolvedValue({
      data: { ...wiring, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    patch
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...wiring, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      });
    await setup();
    const dialog = await openEdit(wiring);
    fireEvent.change(descriptionField(dialog, 'uk'), { target: { value: '' } });
    fireEvent.change(statusSelect(dialog), { target: { value: 'ARCHIVED' } });
    save(dialog);
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    save(dialog);

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(2));
    expect(post).toHaveBeenCalledTimes(1);
    expect(patch.mock.calls[1][1].body.revision).toBe('rev-2');
  });

  it('is not dirty when a hidden price and unit are left behind', async () => {
    await setup();
    const dialog = await openEdit(wiring);
    fireEvent.click(within(dialog).getByLabelText(t.includedInBase));
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value: '40' },
    });
    fireEvent.change(within(dialog).getByLabelText(t.unit), {
      target: { value: 'ROOM' },
    });
    expect(saveButton(dialog)).toBeEnabled();
    fireEvent.click(within(dialog).getByLabelText(t.includedInBase));

    expect(saveButton(dialog)).toBeDisabled();
  });

  it('says the cost applies to new calculations when the status step saved before a failed patch', async () => {
    post.mockResolvedValue({
      data: { ...wiring, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    patch
      .mockResolvedValueOnce(failure(adminErrors.translationMissing()))
      .mockResolvedValueOnce({
        data: { ...wiring, status: 'ARCHIVED', revision: 'rev-3' },
        response: { status: 200 },
      });
    await setup();
    const dialog = await openEdit(wiring);
    fireEvent.change(descriptionField(dialog, 'uk'), { target: { value: '' } });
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

  it('skips the patch when only the status changes', async () => {
    post.mockResolvedValue({
      data: { ...wiring, status: 'ARCHIVED', revision: 'rev-2' },
      response: { status: 200 },
    });
    await setup();
    const dialog = await openEdit(wiring);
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
        data: { ...ventilation, revision: 'rev-2' },
        response: { status: 200 },
      };
    });
    post.mockImplementation(async () => {
      order.push('status');
      return {
        data: { ...ventilation, status: 'PUBLISHED', revision: 'rev-3' },
        response: { status: 200 },
      };
    });
    await setup();
    const dialog = await openEdit(ventilation);
    fireEvent.change(descriptionField(dialog, 'uk'), {
      target: { value: 'Примусова вентиляція.' },
    });
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(order).toEqual(['patch', 'status']);
    expect(post.mock.calls[0][1].body.revision).toBe('rev-2');
  });

  it('marks the description as required only while the status is published', async () => {
    await setup();
    const dialog = await openEdit(ventilation);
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
      data: { ...ventilation, revision: 'rev-2' },
      response: { status: 200 },
    });
    post.mockResolvedValue(failure(adminErrors.translationMissing()));
    await setup();
    const dialog = await openEdit(ventilation);
    fireEvent.change(descriptionField(dialog, 'en'), {
      target: { value: 'Forced ventilation 2' },
    });
    fireEvent.change(statusSelect(dialog), { target: { value: 'PUBLISHED' } });
    save(dialog);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(saveButton(dialog)).toBeEnabled());
    fireEvent.change(statusSelect(dialog), { target: { value: 'DRAFT' } });

    expect(within(dialog).getByText(labels.form.clean)).toBeInTheDocument();
  });

  it('reports a deleted item as not found when resolving a conflict', async () => {
    patch.mockResolvedValue(failure(adminErrors.staleRevision()));
    await setup();
    const dialog = await openEdit(ventilation);
    get.mockImplementation(async (path: string) =>
      path.includes('package-items')
        ? {
            data: { items: [wiring, plumbing] },
            response: { status: 200 },
          }
        : { data: makeAdminMe(), response: { status: 200 } },
    );
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Ventilation 2' } },
    );
    save(dialog);

    expect(
      await within(dialog).findByText(catalogs[lang].Errors.NOT_FOUND),
    ).toBeInTheDocument();
  });

  it('sends the new order when an item is moved with the keyboard controls', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    await setup();
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.list.moveDown, { name: wiring.name[lang] }),
      }),
    );

    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][0]).toBe(
      '/api/v1/admin/engineering/package-items/order',
    );
    expect(put.mock.calls[0][1]).toEqual({
      body: {
        ids: [
          adminIds.packageItems.plumbing,
          adminIds.packageItems.wiring,
          adminIds.packageItems.ventilation,
        ],
      },
    });
  });

  it('shows when each item was last changed', async () => {
    await setup();
    const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(
      new Date(wiring.updatedAt),
    );
    expect(
      screen.getAllByText(message(t.updatedOn, { date })).length,
    ).toBeGreaterThan(0);
  });

  it('says a saved price change applies to new calculations', async () => {
    patch.mockResolvedValue({ data: ventilation, response: { status: 200 } });
    await setup();
    const dialog = await openEdit(ventilation);
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value: '99' },
    });
    save(dialog);

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('keeps the plain saved toast when only the name changes', async () => {
    patch.mockResolvedValue({ data: plumbing, response: { status: 200 } });
    await setup();
    const dialog = await openEdit(plumbing);
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Pipes' } },
    );
    save(dialog);

    await waitFor(() => expect(toastMessages()).toContain(labels.form.saved));
    expect(toastMessages()).not.toContain(labels.form.savedCost);
  });

  it('says a created item applies to new calculations', async () => {
    post.mockResolvedValue({ data: ventilation, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value: '12' },
    });
    save(dialog);

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('says a status toggle applies to new calculations', async () => {
    post.mockResolvedValue({
      data: { ...wiring, status: 'ARCHIVED' },
      response: { status: 200 },
    });
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: wiring.name[lang] }),
      }),
    );

    await waitFor(() =>
      expect(toastMessages()).toContain(labels.form.savedCost),
    );
  });

  it('clears an invalid price when the item becomes included in the base', async () => {
    post.mockResolvedValue({ data: wiring, response: { status: 201 } });
    await setup();
    const dialog = await openCreate();
    fillNames(dialog);
    const price = within(dialog).getByLabelText(new RegExp(t.price));
    fireEvent.change(price, { target: { value: 'abc' } });
    fireEvent.blur(price);
    expect(
      await within(dialog).findByText(labels.fields.invalidPrice),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByLabelText(t.includedInBase));

    expect(price).toHaveValue('');
    expect(
      within(dialog).queryByText(labels.fields.invalidPrice),
    ).not.toBeInTheDocument();
    save(dialog);

    await waitFor(() => expect(post).toHaveBeenCalled());
  });

  it('toggles the status of an item', async () => {
    post.mockResolvedValue({
      data: { ...wiring, status: 'ARCHIVED' },
      response: { status: 200 },
    });
    await setup();
    const toggle = screen.getByRole('switch', {
      name: message(t.activeToggle, { name: wiring.name[lang] }),
    });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/{id}/status',
      {
        params: { path: { id: wiring.id } },
        body: { status: 'ARCHIVED', revision: wiring.revision },
      },
    );
  });

  it('shows an error when the status change conflicts', async () => {
    post.mockResolvedValue(failure(adminErrors.staleRevision()));
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: wiring.name[lang] }),
      }),
    );
    expect(await screen.findByText(t.statusFailed)).toBeInTheDocument();
  });

  it('deletes an item after confirmation', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    await setup();
    fireEvent.click(
      screen.getByRole('button', {
        name: message(t.delete, { name: plumbing.name[lang] }),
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
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/{id}',
      { params: { path: { id: plumbing.id } } },
    );
  });

  it('reports the saved cost change when a later step conflicts, then reports only its own steps', async () => {
    const saved = { ...ventilation, priceCents: 9900, revision: 'rev-2' };
    patch.mockResolvedValueOnce({ data: saved, response: { status: 200 } });
    post.mockResolvedValueOnce(failure(adminErrors.staleRevision()));
    await setup();
    const dialog = await openEdit(ventilation);
    const latest = { ...saved, revision: 'rev-9' };
    get.mockImplementation(async (path: string) =>
      path.includes('package-items')
        ? {
            data: { items: [wiring, plumbing, latest] },
            response: { status: 200 },
          }
        : { data: makeAdminMe(), response: { status: 200 } },
    );
    fireEvent.change(within(dialog).getByLabelText(new RegExp(t.price)), {
      target: { value: '99' },
    });
    fireEvent.change(descriptionField(dialog, 'uk'), {
      target: { value: 'Примусова вентиляція.' },
    });
    fireEvent.change(within(dialog).getByLabelText(t.status), {
      target: { value: 'PUBLISHED' },
    });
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
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Ventilation 2' } },
    );
    save(dialog);

    await waitFor(() => expect(toastMessages()).toContain(labels.form.saved));
    expect(toastMessages()).not.toContain(labels.form.savedCost);
    expect(toastMessages()).not.toContain(labels.form.savedPartial);
  });

  it('sends the status change after accepting a newer version with a different status', async () => {
    patch.mockResolvedValueOnce(failure(adminErrors.staleRevision()));
    await setup();
    const dialog = await openEdit(ventilation);
    const latest = { ...ventilation, status: 'PUBLISHED', revision: 'rev-9' };
    get.mockImplementation(async (path: string) =>
      path.includes('package-items')
        ? {
            data: { items: [wiring, plumbing, latest] },
            response: { status: 200 },
          }
        : { data: makeAdminMe(), response: { status: 200 } },
    );
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Ventilation 2' } },
    );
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

  it('shows a server error on a field hidden by the base package in the banner', async () => {
    patch.mockResolvedValue(
      failure(
        makeAdminFailure(400, 'VALIDATION_FAILED', {
          fields: [{ path: 'priceCents', code: 'PRICE_REQUIRED' }],
        }),
      ),
    );
    await setup();
    const dialog = await openEdit(wiring);
    fireEvent.change(
      within(dialog).getByLabelText(
        `${t.name} (${labels.fields.languages.en})`,
      ),
      { target: { value: 'Wiring 2' } },
    );
    save(dialog);

    expect(
      await within(dialog).findByText(catalogs[lang].AdminErrors.validation),
    ).toBeInTheDocument();
  });

  it('disables reordering and editing while a status change is in flight', async () => {
    post.mockReturnValue(new Promise(() => {}));
    await setup();
    fireEvent.click(
      screen.getByRole('switch', {
        name: message(t.activeToggle, { name: wiring.name[lang] }),
      }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: message(t.edit, { name: plumbing.name[lang] }),
        }),
      ).toBeDisabled(),
    );
    expect(
      screen.getByRole('button', {
        name: message(t.list.moveDown, { name: wiring.name[lang] }),
      }),
    ).toBeDisabled();
  });
});
