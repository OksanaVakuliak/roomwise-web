import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { toast, useToasts } from '@/lib/toast';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { adminActor } from '@/test/fixtures/admin/ids';
import {
  type AdminLead,
  makeAdminLead,
  makeAdminLeadCalculation,
  makeMaskedAdminLead,
} from '@/test/fixtures/admin/leads';
import { makeAdminMe, makeDemoMe } from '@/test/fixtures/admin/me';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../messages/en.json';
import uk from '../../../../messages/uk.json';
import { LeadDetail } from './LeadDetail';

vi.setConfig({ testTimeout: 20_000 });

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const leadUrl = '/api/v1/admin/leads/{id}';
const ok = (data: unknown, status = 200) => ({
  data,
  response: { status },
});
const failure = (error: { status: number; body: unknown }) => ({
  error: error.body,
  response: { status: error.status },
});

const toastMessages = () =>
  useToasts.getState().items.map((item) => item.message);

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  for (const { id } of useToasts.getState().items) toast.dismiss(id);
});

describe.each(forEachLocale)('LeadDetail (%s)', (locale: Locale) => {
  const lang = locale as 'en' | 'uk';
  const catalog = catalogs[lang];
  const t = catalog.AdminLeads.detail;
  const statuses = catalog.Admin.status;

  function render(
    lead: AdminLead = makeAdminLead(),
    { demo = false, notFound = false, broken = false, badId = false } = {},
  ) {
    get.mockImplementation((path: string) => {
      if (path === '/api/v1/admin/auth/me') {
        return Promise.resolve(ok(demo ? makeDemoMe() : makeAdminMe()));
      }
      if (path === leadUrl) {
        return Promise.resolve(
          notFound || broken || badId
            ? failure({
                status: notFound ? 404 : badId ? 400 : 500,
                body: { error: { code: notFound ? 'NOT_FOUND' : 'INTERNAL' } },
              })
            : ok(lead),
        );
      }
      return Promise.reject(new Error(`unexpected GET ${path}`));
    });
    return renderWithProviders(
      <AdminSessionProvider>
        <LeadDetail leadId={lead.id} />
      </AdminSessionProvider>,
      { locale, url: `/admin/leads/${lead.id}` },
    );
  }

  const title = (lead: AdminLead) =>
    t.title.replace('{number}', String(lead.number));
  const heading = (lead: AdminLead) =>
    screen.findByRole('heading', { level: 1, name: title(lead) });

  it('shows contacts, consent with its date, comment and history, axe clean', async () => {
    const lead = makeAdminLead();
    const { container } = render(lead);
    await heading(lead);

    expect(screen.getByText(lead.name)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: lead.phone })).toHaveAttribute(
      'href',
      'tel:+380000000001',
    );
    expect(
      screen.getByRole('link', { name: lead.email as string }),
    ).toHaveAttribute('href', `mailto:${lead.email}`);
    expect(screen.getByText(lead.consentText as string)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(t.consent.givenAt.split('{date}')[0])),
    ).toBeInTheDocument();
    expect(screen.getByText(lead.comment as string)).toBeInTheDocument();
    expect(screen.getByText(t.history.created)).toBeInTheDocument();
    expect(screen.getAllByText(statuses.NEW).length).toBeGreaterThan(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('lists the risks of the lead with room, note number and title, axe clean', async () => {
    const lead = makeAdminLead({
      risks: [
        {
          roomClientId: 'room-1',
          roomName: 'Bathroom',
          surface: 'FLOOR',
          categoryId: 'cat-floor',
          number: 2,
          ruleId: 'rule-heated-laminate',
          title: {
            en: 'Laminate over a heated floor',
            uk: 'Ламінат на теплій підлозі',
          },
        },
      ],
    });
    const { container } = render(lead);
    await heading(lead);

    const section = screen
      .getByRole('heading', { level: 2, name: t.sections.risks })
      .closest('section') as HTMLElement;
    expect(
      within(section).getByText(
        `Bathroom · ${t.risks.note.replace('{number}', '2')}`,
      ),
    ).toBeInTheDocument();
    expect(
      within(section).getByText(
        lang === 'en'
          ? 'Laminate over a heated floor'
          : 'Ламінат на теплій підлозі',
      ),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('hides the risks block when the lead has none', async () => {
    const lead = makeAdminLead({ risks: [] });
    render(lead);
    await heading(lead);

    expect(
      screen.queryByRole('heading', { name: t.sections.risks }),
    ).not.toBeInTheDocument();
  });

  it('opens the calculation snapshot in a new tab', async () => {
    const lead = makeAdminLead();
    render(lead);
    await heading(lead);

    const link = screen.getByRole('link', {
      name: t.calculation.open.replace('{version}', '3'),
    });
    expect(link).toHaveAttribute(
      'href',
      `/${locale}/calculations/k3m9x2q7/v/3`,
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('flags an expired calculation', async () => {
    const lead = makeAdminLead({
      calculation: makeAdminLeadCalculation({ expired: true }),
    });
    render(lead);
    await heading(lead);

    expect(
      screen.getByText(new RegExp(t.calculation.expired.split('{date}')[0])),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        new RegExp(t.calculation.validUntil.split('{date}')[0]),
      ),
    ).not.toBeInTheDocument();
  });

  it('lists the status history with authors and the notes', async () => {
    const lead = makeAdminLead({
      status: 'IN_PROGRESS',
      statusHistory: [
        {
          fromStatus: null,
          toStatus: 'NEW',
          changedAt: '2026-11-17T08:00:00.000Z',
          changedBy: null,
        },
        {
          fromStatus: 'NEW',
          toStatus: 'IN_PROGRESS',
          changedAt: '2026-11-19T09:00:00.000Z',
          changedBy: adminActor,
        },
      ],
      notes: [
        {
          id: 'n1',
          text: 'Called, agreed a visit on Friday.',
          createdAt: '2026-11-19T09:00:00.000Z',
          author: adminActor,
        },
      ],
    });
    render(lead);
    await heading(lead);

    expect(
      screen.getAllByText(new RegExp(`^${t.history.system} · `)).length,
    ).toBe(1);
    expect(
      screen.getAllByText(adminActor.login, { exact: false }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText('Called, agreed a visit on Friday.'),
    ).toBeInTheDocument();
  });

  it('shows a not found state', async () => {
    render(makeAdminLead(), { notFound: true });
    expect(await screen.findByText(t.notFoundTitle)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: t.metaTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.back })).toHaveAttribute(
      'href',
      `/${locale}/admin/leads`,
    );
  });

  it('treats a malformed id as not found', async () => {
    render(makeAdminLead(), { badId: true });
    expect(await screen.findByText(t.notFoundTitle)).toBeInTheDocument();
  });

  it('keeps the page heading when the lead fails to load', async () => {
    render(makeAdminLead(), { broken: true });
    expect(await screen.findByText(t.loadFailed)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: t.metaTitle }),
    ).toBeInTheDocument();
  });

  it('changes the status with the revision and the language', async () => {
    const lead = makeAdminLead();
    post.mockResolvedValue(ok({ ...lead, status: 'IN_PROGRESS' }));
    render(lead);
    await heading(lead);

    const apply = screen.getByRole('button', { name: t.status.apply });
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t.status.label), {
      target: { value: 'IN_PROGRESS' },
    });
    fireEvent.click(apply);

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/admin/leads/{id}/status', {
        params: { path: { id: lead.id }, query: { lang } },
        body: { status: 'IN_PROGRESS', revision: lead.revision },
      }),
    );
    await waitFor(() =>
      expect(toastMessages()).toContain(catalog.Admin.form.saved),
    );
  });

  it('shows the stale revision error and keeps the page', async () => {
    const lead = makeAdminLead();
    post.mockResolvedValue(failure(adminErrors.staleRevision()));
    render(lead);
    await heading(lead);

    fireEvent.change(screen.getByLabelText(t.status.label), {
      target: { value: 'DONE' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.status.apply }));

    expect(await screen.findByText(t.status.failed)).toBeInTheDocument();
    expect(screen.getByText(catalog.AdminErrors.stale)).toBeInTheDocument();
  });

  it('adds a note and clears the field', async () => {
    const lead = makeAdminLead();
    post.mockResolvedValue(
      ok(
        {
          id: 'n1',
          text: 'Call back',
          createdAt: '2026-11-19T09:00:00.000Z',
          author: adminActor,
        },
        201,
      ),
    );
    render(lead);
    await heading(lead);

    const field = screen.getByLabelText(t.notes.label);
    fireEvent.change(field, { target: { value: '  Call back  ' } });
    fireEvent.click(screen.getByRole('button', { name: t.notes.add }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/admin/leads/{id}/notes', {
        params: { path: { id: lead.id } },
        body: { text: 'Call back' },
      }),
    );
    await waitFor(() => expect(field).toHaveValue(''));
  });

  it('refuses an empty note', async () => {
    const lead = makeAdminLead();
    render(lead);
    await heading(lead);

    fireEvent.click(screen.getByRole('button', { name: t.notes.add }));

    expect(await screen.findByText(t.notes.required)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('deletes after confirmation and returns to the list', async () => {
    const lead = makeAdminLead();
    del.mockResolvedValue({ response: { status: 204 } });
    const { router } = render(lead);
    await heading(lead);

    fireEvent.click(screen.getByRole('button', { name: t.delete.button }));
    const dialog = await screen.findByRole('dialog');
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.dialog.confirm }),
    );

    await waitFor(() =>
      expect(del).toHaveBeenCalledWith(leadUrl, {
        params: { path: { id: lead.id } },
      }),
    );
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(`/${locale}/admin/leads`),
    );
    expect(toastMessages()).toContain(t.delete.done);
  });

  it('keeps the lead when the confirmation is cancelled', async () => {
    const lead = makeAdminLead();
    render(lead);
    await heading(lead);

    fireEvent.click(screen.getByRole('button', { name: t.delete.button }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: t.delete.dialog.cancel }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(del).not.toHaveBeenCalled();
  });

  it('marks masked note texts as hidden in demo', async () => {
    const lead = makeMaskedAdminLead({
      notes: [
        {
          id: 'n1',
          text: null,
          createdAt: '2026-11-19T09:00:00.000Z',
          author: null,
        },
      ],
    });
    render(lead, { demo: true });
    await heading(lead);

    expect(screen.getByText(t.notes.hiddenInDemo)).toBeInTheDocument();
  });

  it('shows masked contacts without comment or notes and disables every action in demo', async () => {
    const lead = makeMaskedAdminLead({ notes: [] });
    const { container } = render(lead, { demo: true });
    await heading(lead);

    expect(screen.getByText(lead.name)).toBeInTheDocument();
    expect(screen.getByText(lead.phone)).toBeInTheDocument();
    expect(screen.getByText(lead.email as string)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: lead.phone })).toBeNull();
    expect(screen.getByText(t.comment.hiddenInDemo)).toBeInTheDocument();
    expect(screen.getByText(t.notes.hiddenInDemo)).toBeInTheDocument();

    const reason = catalog.Admin.demo.reason.leads;
    await waitFor(() =>
      expect(screen.getByLabelText(t.notes.label)).toBeDisabled(),
    );
    for (const name of [t.status.apply, t.notes.add, t.delete.button]) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAccessibleDescription(reason);
      fireEvent.click(button);
    }
    expect(screen.getByLabelText(t.status.label)).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });
});
