import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { makeAdminLead, makeAdminLeads } from '@/test/fixtures/admin/leads';
import { createTestQueryClient } from '@/test/render-with-providers';
import { adminKeys } from './keys';
import {
  addLeadNote,
  changeLeadStatus,
  deleteLead,
  fetchLead,
  fetchLeads,
  fetchNewLeadsCount,
  NEW_LEADS_REFETCH_MS,
  useChangeLeadStatus,
  useDeleteLead,
  useLead,
  useLeads,
  useNewLeadsCount,
} from './leads';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;
const del = vi.mocked(api.DELETE) as unknown as ReturnType<typeof vi.fn>;

function setup() {
  const queryClient = createTestQueryClient();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }
  return { queryClient, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe('fetchNewLeadsCount', () => {
  it('requests one NEW lead and returns the total', async () => {
    get.mockResolvedValue({
      data: { ...makeAdminLeads(), total: 7 },
      response: { status: 200 },
    });

    await expect(fetchNewLeadsCount()).resolves.toBe(7);
    expect(get).toHaveBeenCalledWith('/api/v1/admin/leads', {
      params: { query: { status: 'NEW', pageSize: 1 } },
    });
  });
});

describe('useNewLeadsCount', () => {
  it('exposes the total under the leads key and polls every minute', async () => {
    get.mockResolvedValue({
      data: { ...makeAdminLeads(), total: 3 },
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useNewLeadsCount(), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(3));

    const query = queryClient
      .getQueryCache()
      .find({ queryKey: adminKeys.area('leads', 'new-count') });
    expect(query).toBeDefined();
    expect(NEW_LEADS_REFETCH_MS).toBe(60_000);
    expect(query?.observers[0]?.options.refetchInterval).toBe(60_000);
  });

  it('waits for the server to warm up', () => {
    useWarmup.setState({ server: 'warming' });
    const { wrapper } = setup();

    renderHook(() => useNewLeadsCount(), { wrapper });

    expect(get).not.toHaveBeenCalled();
  });
});

describe('leads requests', () => {
  it('lists with search, status and page and drops empty params', async () => {
    get.mockResolvedValue({
      data: makeAdminLeads(),
      response: { status: 200 },
    });

    await fetchLeads({
      q: '1042',
      status: 'NEW',
      page: 2,
      pageSize: 20,
    });
    await fetchLeads({ q: '', status: undefined, page: 1 });

    expect(get).toHaveBeenNthCalledWith(1, '/api/v1/admin/leads', {
      params: { query: { q: '1042', status: 'NEW', page: 2, pageSize: 20 } },
    });
    expect(get).toHaveBeenNthCalledWith(2, '/api/v1/admin/leads', {
      params: { query: { page: 1 } },
    });
  });

  it('loads a lead in the requested language', async () => {
    const lead = makeAdminLead();
    get.mockResolvedValue({ data: lead, response: { status: 200 } });

    await expect(fetchLead(lead.id, 'uk')).resolves.toEqual(lead);
    expect(get).toHaveBeenCalledWith('/api/v1/admin/leads/{id}', {
      params: { path: { id: lead.id }, query: { lang: 'uk' } },
    });
  });

  it('posts the status with the revision and the language', async () => {
    const lead = makeAdminLead();
    post.mockResolvedValue({ data: lead, response: { status: 200 } });
    const body = { status: 'IN_PROGRESS' as const, revision: lead.revision };

    await changeLeadStatus(createWriteGate(), lead.id, body, 'en');

    expect(post).toHaveBeenCalledWith('/api/v1/admin/leads/{id}/status', {
      params: { path: { id: lead.id }, query: { lang: 'en' } },
      body,
    });
  });

  it('surfaces a stale revision on a status change', async () => {
    const { status, body } = adminErrors.staleRevision();
    post.mockResolvedValue({ error: body, response: { status } });

    await expect(
      changeLeadStatus(
        createWriteGate(),
        'l1',
        { status: 'DONE', revision: makeAdminLead().revision },
        'en',
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('posts a note', async () => {
    post.mockResolvedValue({
      data: { id: 'n1', text: 'Called', createdAt: '', author: null },
      response: { status: 201 },
    });

    await addLeadNote(createWriteGate(), 'l1', { text: 'Called' });

    expect(post).toHaveBeenCalledWith('/api/v1/admin/leads/{id}/notes', {
      params: { path: { id: 'l1' } },
      body: { text: 'Called' },
    });
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(deleteLead(createWriteGate(), 'l1')).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith('/api/v1/admin/leads/{id}', {
      params: { path: { id: 'l1' } },
    });
  });
});

describe('leads hooks', () => {
  it('keys the list by its params and the item by id and language', async () => {
    const lead = makeAdminLead();
    get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path === '/api/v1/admin/leads' ? makeAdminLeads() : lead,
        response: { status: 200 },
      }),
    );
    const { queryClient, wrapper } = setup();

    const list = renderHook(() => useLeads({ status: 'NEW' }), { wrapper });
    const item = renderHook(() => useLead(lead.id, 'en'), { wrapper });
    await waitFor(() => expect(list.result.current.data).toBeDefined());
    await waitFor(() => expect(item.result.current.data).toBeDefined());

    expect(
      queryClient.getQueryData(
        adminKeys.area('leads', 'list', { status: 'NEW' }),
      ),
    ).toBeDefined();
    expect(
      queryClient.getQueryData(adminKeys.area('leads', 'item', lead.id, 'en')),
    ).toEqual(lead);
  });

  it('refreshes the leads area after a status change', async () => {
    const lead = makeAdminLead();
    post.mockResolvedValue({ data: lead, response: { status: 200 } });
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(adminKeys.area('leads', 'new-count'), 3);

    const { result } = renderHook(() => useChangeLeadStatus(), { wrapper });
    await act(() =>
      result.current.mutateAsync({
        id: lead.id,
        lang: 'en',
        body: { status: 'DONE', revision: lead.revision },
      }),
    );

    expect(
      queryClient.getQueryState(adminKeys.area('leads', 'new-count'))
        ?.isInvalidated,
    ).toBe(true);
  });

  it('reloads the lead after a stale status change', async () => {
    const lead = makeAdminLead();
    const { status, body } = adminErrors.staleRevision();
    post.mockResolvedValue({ error: body, response: { status } });
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(
      adminKeys.area('leads', 'item', lead.id, 'en'),
      lead,
    );

    const { result } = renderHook(() => useChangeLeadStatus(), { wrapper });
    await act(() =>
      result.current
        .mutateAsync({
          id: lead.id,
          lang: 'en',
          body: { status: 'DONE', revision: lead.revision },
        })
        .catch(() => undefined),
    );

    expect(
      queryClient.getQueryState(adminKeys.area('leads', 'item', lead.id, 'en'))
        ?.isInvalidated,
    ).toBe(true);
  });

  it('removes the deleted lead from cached list pages', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const { queryClient, wrapper } = setup();
    const kept = { id: 'l2' };
    queryClient.setQueryData(adminKeys.area('leads', 'list', {}), {
      items: [{ id: 'l1' }, kept],
      total: 2,
    });

    const { result } = renderHook(() => useDeleteLead(), { wrapper });
    await act(() => result.current.mutateAsync('l1'));

    expect(
      queryClient.getQueryData(adminKeys.area('leads', 'list', {})),
    ).toEqual({ items: [kept], total: 1 });
  });

  it('drops the deleted lead and keeps the list refreshed', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const { queryClient, wrapper } = setup();
    queryClient.setQueryData(adminKeys.area('leads', 'item', 'l1', 'en'), {});
    queryClient.setQueryData(adminKeys.area('leads', 'list', {}), {
      items: [],
      total: 0,
    });

    const { result } = renderHook(() => useDeleteLead(), { wrapper });
    await act(() => result.current.mutateAsync('l1'));

    expect(
      queryClient.getQueryData(adminKeys.area('leads', 'item', 'l1', 'en')),
    ).toBeUndefined();
    expect(
      queryClient.getQueryState(adminKeys.area('leads', 'list', {}))
        ?.isInvalidated,
    ).toBe(true);
  });
});
