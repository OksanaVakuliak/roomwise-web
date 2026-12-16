import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import {
  makeAdminCompatibilityRule,
  makeAdminCompatibilityRules,
  makeAdminLayerTemplate,
  makeAdminLayerTemplates,
} from '@/test/fixtures/admin/cuts';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { createTestQueryClient } from '@/test/render-with-providers';
import {
  changeLayerTemplateStatus,
  createCompatibilityRule,
  createLayerTemplate,
  deleteCompatibilityRule,
  deleteLayerTemplate,
  fetchCompatibilityRule,
  fetchCompatibilityRules,
  fetchLayerTemplate,
  fetchLayerTemplates,
  reorderCompatibilityRules,
  updateCompatibilityRule,
  updateLayerTemplate,
  useChangeLayerTemplateStatus,
  useCompatibilityRule,
  useCompatibilityRules,
  useCreateCompatibilityRule,
  useCreateLayerTemplate,
  useDeleteCompatibilityRule,
  useDeleteLayerTemplate,
  useLayerTemplate,
  useLayerTemplates,
  useReorderCompatibilityRules,
  useUpdateCompatibilityRule,
  useUpdateLayerTemplate,
} from './cuts';
import { adminKeys } from './keys';

vi.mock('@/lib/api/client', () => ({
  api: {
    GET: vi.fn(),
    POST: vi.fn(),
    PATCH: vi.fn(),
    PUT: vi.fn(),
    DELETE: vi.fn(),
  },
}));

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;
const get = mocked(api.GET);
const post = mocked(api.POST);
const patch = mocked(api.PATCH);
const put = mocked(api.PUT);
const del = mocked(api.DELETE);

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

describe('layer template queries', () => {
  it('lists templates for a surface under the cuts key', async () => {
    get.mockResolvedValue({
      data: makeAdminLayerTemplates(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useLayerTemplates('FLOOR'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toHaveLength(3));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/cuts/layer-templates', {
      params: { query: { surface: 'FLOOR' } },
    });
    expect(
      queryClient.getQueryData(
        adminKeys.area('cuts', 'templates', 'list', 'FLOOR'),
      ),
    ).toBeDefined();
  });

  it('lists every surface without a filter', async () => {
    get.mockResolvedValue({
      data: makeAdminLayerTemplates(),
      response: { status: 200 },
    });

    await fetchLayerTemplates();

    expect(get).toHaveBeenCalledWith('/api/v1/admin/cuts/layer-templates', {
      params: { query: {} },
    });
  });

  it('fetches one template', async () => {
    const template = makeAdminLayerTemplate();
    get.mockResolvedValue({ data: template, response: { status: 200 } });

    await expect(fetchLayerTemplate(template.id)).resolves.toEqual(template);
    expect(get).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/layer-templates/{id}',
      { params: { path: { id: template.id } } },
    );
  });

  it('stays idle without an id', () => {
    const { wrapper } = setup();

    const { result } = renderHook(() => useLayerTemplate(undefined), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(get).not.toHaveBeenCalled();
  });
});

describe('layer template writes', () => {
  const { id: _id, status: _status, ...base } = makeAdminLayerTemplate();
  const createBody = {
    surface: base.surface,
    name: base.name,
    layers: base.layers,
  };

  it('creates a template', async () => {
    const template = makeAdminLayerTemplate({ status: 'DRAFT' });
    post.mockResolvedValue({ data: template, response: { status: 201 } });

    await expect(
      createLayerTemplate(createWriteGate(), createBody),
    ).resolves.toEqual(template);
    expect(post).toHaveBeenCalledWith('/api/v1/admin/cuts/layer-templates', {
      body: createBody,
    });
  });

  it('sends a create once and rejects when the network fails', async () => {
    post.mockRejectedValue(new Error('offline'));

    await expect(
      createLayerTemplate(createWriteGate(), createBody),
    ).rejects.toMatchObject({ status: 0 });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('updates with the revision', async () => {
    const template = makeAdminLayerTemplate();
    patch.mockResolvedValue({ data: template, response: { status: 200 } });
    const body = { name: template.name, revision: template.revision };

    await updateLayerTemplate(createWriteGate(), template.id, body);

    expect(patch).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/layer-templates/{id}',
      { params: { path: { id: template.id } }, body },
    );
  });

  it('surfaces a stale revision on update', async () => {
    const { status, body } = adminErrors.staleRevision();
    patch.mockResolvedValue({ error: body, response: { status } });

    await expect(
      updateLayerTemplate(createWriteGate(), 't1', {
        revision: makeAdminLayerTemplate().revision,
      }),
    ).rejects.toMatchObject({
      status: 409,
      apiError: { code: 'STALE_REVISION' },
    });
  });

  it('posts the status change with the revision', async () => {
    const template = makeAdminLayerTemplate();
    post.mockResolvedValue({ data: template, response: { status: 200 } });
    const body = { status: 'PUBLISHED' as const, revision: template.revision };

    await changeLayerTemplateStatus(createWriteGate(), template.id, body);

    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/layer-templates/{id}/status',
      { params: { path: { id: template.id } }, body },
    );
  });

  it('surfaces a taken publish target', async () => {
    const { status, body } = makeAdminFailure(422, 'TEMPLATE_TARGET_TAKEN');
    post.mockResolvedValue({ error: body, response: { status } });

    await expect(
      changeLayerTemplateStatus(createWriteGate(), 't1', {
        status: 'PUBLISHED',
        revision: makeAdminLayerTemplate().revision,
      }),
    ).rejects.toMatchObject({
      status: 422,
      apiError: { code: 'TEMPLATE_TARGET_TAKEN' },
    });
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(
      deleteLayerTemplate(createWriteGate(), 't1'),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/layer-templates/{id}',
      { params: { path: { id: 't1' } } },
    );
  });

  it('surfaces a published template on delete', async () => {
    const { status, body } = makeAdminFailure(409, 'TEMPLATE_PUBLISHED');
    del.mockResolvedValue({ error: body, response: { status } });

    await expect(
      deleteLayerTemplate(createWriteGate(), 't1'),
    ).rejects.toMatchObject({
      status: 409,
      apiError: { code: 'TEMPLATE_PUBLISHED' },
    });
  });
});

describe('compatibility rule queries and writes', () => {
  const rule = makeAdminCompatibilityRule();
  const { id: _id, sortOrder: _order, revision, ...rest } = rule;
  const createBody = {
    key: rest.key,
    severity: rest.severity,
    subject: rest.subject,
    context: rest.context,
    requires: rest.requires,
    message: rest.message,
    tag: rest.tag,
    enabled: true,
  };

  it('lists rules under the cuts key', async () => {
    get.mockResolvedValue({
      data: makeAdminCompatibilityRules(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useCompatibilityRules(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/cuts/compatibility-rules');
    expect(
      queryClient.getQueryData(adminKeys.area('cuts', 'rules', 'list')),
    ).toBeDefined();
  });

  it('fetches the list without a hook', async () => {
    get.mockResolvedValue({
      data: makeAdminCompatibilityRules(),
      response: { status: 200 },
    });

    await expect(fetchCompatibilityRules()).resolves.toHaveLength(3);
  });

  it('fetches one rule', async () => {
    get.mockResolvedValue({ data: rule, response: { status: 200 } });

    await expect(fetchCompatibilityRule(rule.id)).resolves.toEqual(rule);
    expect(get).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/compatibility-rules/{id}',
      { params: { path: { id: rule.id } } },
    );
  });

  it('loads one rule under the cuts key', async () => {
    get.mockResolvedValue({ data: rule, response: { status: 200 } });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useCompatibilityRule(rule.id), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toEqual(rule));

    expect(
      queryClient.getQueryData(
        adminKeys.area('cuts', 'rules', 'item', rule.id),
      ),
    ).toEqual(rule);
  });

  it('stays idle without a rule id', () => {
    const { wrapper } = setup();

    const { result } = renderHook(() => useCompatibilityRule(undefined), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(get).not.toHaveBeenCalled();
  });

  it('creates a rule', async () => {
    post.mockResolvedValue({ data: rule, response: { status: 201 } });

    await expect(
      createCompatibilityRule(createWriteGate(), createBody),
    ).resolves.toEqual(rule);
    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/compatibility-rules',
      { body: createBody },
    );
  });

  it('surfaces a taken key', async () => {
    const { status, body } = makeAdminFailure(409, 'KEY_TAKEN');
    post.mockResolvedValue({ error: body, response: { status } });

    await expect(
      createCompatibilityRule(createWriteGate(), createBody),
    ).rejects.toMatchObject({ status: 409, apiError: { code: 'KEY_TAKEN' } });
  });

  it('updates with the revision', async () => {
    patch.mockResolvedValue({ data: rule, response: { status: 200 } });
    const body = { enabled: false, revision };

    await updateCompatibilityRule(createWriteGate(), rule.id, body);

    expect(patch).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/compatibility-rules/{id}',
      { params: { path: { id: rule.id } }, body },
    );
  });

  it('surfaces a stale revision on update', async () => {
    const { status, body } = adminErrors.staleRevision();
    patch.mockResolvedValue({ error: body, response: { status } });

    await expect(
      updateCompatibilityRule(createWriteGate(), rule.id, { revision }),
    ).rejects.toMatchObject({
      status: 409,
      apiError: { code: 'STALE_REVISION' },
    });
  });

  it('sends the order', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const ids = makeAdminCompatibilityRules().items.map((item) => item.id);

    await expect(
      reorderCompatibilityRules(createWriteGate(), { ids }),
    ).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/compatibility-rules/order',
      { body: { ids } },
    );
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(
      deleteCompatibilityRule(createWriteGate(), rule.id),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/cuts/compatibility-rules/{id}',
      { params: { path: { id: rule.id } } },
    );
  });
});

describe('cuts mutations', () => {
  async function mountWithList<Write>(
    useList: () => unknown,
    useWrite: () => Write,
    data: unknown,
  ) {
    get.mockResolvedValue({ data, response: { status: 200 } });
    const { wrapper } = setup();
    const hook = renderHook(
      () => ({ list: useList() as { data?: unknown }, write: useWrite() }),
      { wrapper },
    );
    await waitFor(() => expect(hook.result.current.list.data).toBeDefined());
    expect(get).toHaveBeenCalledTimes(1);
    return hook.result;
  }

  const mountTemplates = <Write,>(useWrite: () => Write) =>
    mountWithList(
      () => useLayerTemplates('FLOOR'),
      useWrite,
      makeAdminLayerTemplates(),
    );
  const mountRules = <Write,>(useWrite: () => Write) =>
    mountWithList(
      useCompatibilityRules,
      useWrite,
      makeAdminCompatibilityRules(),
    );

  it('refetches after creating a template', async () => {
    post.mockResolvedValue({
      data: makeAdminLayerTemplate(),
      response: { status: 201 },
    });
    const result = await mountTemplates(useCreateLayerTemplate);
    const { name, layers } = makeAdminLayerTemplate();

    await act(async () => {
      await result.current.write.mutateAsync({
        surface: 'FLOOR',
        name,
        layers,
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after updating a template', async () => {
    const template = makeAdminLayerTemplate();
    patch.mockResolvedValue({ data: template, response: { status: 200 } });
    const result = await mountTemplates(useUpdateLayerTemplate);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: template.id,
        body: { revision: template.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after a template status change', async () => {
    const template = makeAdminLayerTemplate();
    post.mockResolvedValue({ data: template, response: { status: 200 } });
    const result = await mountTemplates(useChangeLayerTemplateStatus);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: template.id,
        body: { status: 'ARCHIVED', revision: template.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after deleting a template', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const result = await mountTemplates(useDeleteLayerTemplate);

    await act(async () => {
      await result.current.write.mutateAsync(makeAdminLayerTemplate().id);
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after updating a rule', async () => {
    const rule = makeAdminCompatibilityRule();
    patch.mockResolvedValue({ data: rule, response: { status: 200 } });
    const result = await mountRules(useUpdateCompatibilityRule);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: rule.id,
        body: { revision: rule.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after creating a rule', async () => {
    const {
      id: _id,
      sortOrder: _order,
      revision: _rev,
      ...rest
    } = makeAdminCompatibilityRule();
    post.mockResolvedValue({
      data: makeAdminCompatibilityRule(),
      response: { status: 201 },
    });
    const result = await mountRules(useCreateCompatibilityRule);

    await act(async () => {
      await result.current.write.mutateAsync({
        key: rest.key,
        severity: rest.severity,
        subject: rest.subject,
        context: rest.context,
        requires: rest.requires,
        message: rest.message,
        tag: rest.tag,
        enabled: true,
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after reordering rules', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const result = await mountRules(useReorderCompatibilityRules);
    const ids = makeAdminCompatibilityRules()
      .items.map((item) => item.id)
      .reverse();

    await act(async () => {
      await result.current.write.mutateAsync({ ids });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after deleting a rule', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const result = await mountRules(useDeleteCompatibilityRule);

    await act(async () => {
      await result.current.write.mutateAsync(makeAdminCompatibilityRule().id);
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
  describe.each([
    {
      name: 'template',
      itemKey: (id: string) => adminKeys.area('cuts', 'templates', 'item', id),
      useItem: useLayerTemplate,
      useList: () => useLayerTemplates('FLOOR'),
      useDelete: useDeleteLayerTemplate,
      record: makeAdminLayerTemplate(),
      list: makeAdminLayerTemplates(),
    },
    {
      name: 'rule',
      itemKey: (id: string) => adminKeys.area('cuts', 'rules', 'item', id),
      useItem: useCompatibilityRule,
      useList: useCompatibilityRules,
      useDelete: useDeleteCompatibilityRule,
      record: makeAdminCompatibilityRule(),
      list: makeAdminCompatibilityRules(),
    },
  ])('deleting a $name', (scenario) => {
    it('drops the item query without refetching it and refreshes the list', async () => {
      const { queryClient, wrapper } = setup();
      get.mockImplementation(async (path: string) => ({
        data: path.endsWith('/{id}') ? scenario.record : scenario.list,
        response: { status: 200 },
      }));
      del.mockResolvedValue({ response: { status: 204 } });
      const observers = renderHook(
        () => ({
          item: scenario.useItem(scenario.record.id),
          list: scenario.useList() as { data?: unknown },
        }),
        { wrapper },
      );
      const hook = renderHook(() => scenario.useDelete(), { wrapper });
      await waitFor(() => {
        expect(observers.result.current.item.data).toBeDefined();
        expect(observers.result.current.list.data).toBeDefined();
      });
      const itemCalls = () =>
        get.mock.calls.filter(([path]) => String(path).endsWith('/{id}'))
          .length;
      const listCalls = () => get.mock.calls.length - itemCalls();
      expect(itemCalls()).toBe(1);
      expect(listCalls()).toBe(1);

      await act(async () => {
        await hook.result.current.mutateAsync(scenario.record.id);
      });

      await waitFor(() => expect(listCalls()).toBe(2));
      expect(itemCalls()).toBe(1);
      expect(
        queryClient.getQueryCache().find({
          queryKey: scenario.itemKey(scenario.record.id),
        }),
      ).toBeUndefined();
    });
  });
});
