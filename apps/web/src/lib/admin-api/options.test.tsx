import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import {
  makeAdminOption,
  makeAdminOptions,
} from '@/test/fixtures/admin/options';
import { createTestQueryClient } from '@/test/render-with-providers';
import { adminKeys } from './keys';
import {
  changeOptionStatus,
  createOption,
  deleteOption,
  reorderOptions,
  updateOption,
  useChangeOptionStatus,
  useCreateOption,
  useDeleteOption,
  useOption,
  useOptions,
  useReorderOptions,
  useUpdateOption,
} from './options';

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

function makeCreateBody() {
  const option = makeAdminOption();
  return {
    kind: option.kind,
    name: option.name,
    description: option.description,
    priceCents: option.priceCents,
    confirmZeroPrice: false,
    unit: option.unit,
    roomTypeIds: option.roomTypeIds,
    priceCoefficientKeys: option.priceCoefficientKeys,
    scopes: option.scopes,
  };
}

describe('options queries', () => {
  it('lists options of a kind under a kind-specific key', async () => {
    get.mockResolvedValue({
      data: makeAdminOptions(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useOptions('ENGINEERING'), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toHaveLength(4));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/options', {
      params: { query: { kind: 'ENGINEERING' } },
    });
    expect(
      queryClient.getQueryData(
        adminKeys.area('options', 'list', 'ENGINEERING'),
      ),
    ).toBeDefined();
    expect(
      queryClient.getQueryData(adminKeys.area('options', 'list', 'ADDITIONAL')),
    ).toBeUndefined();
  });

  it('fetches one option', async () => {
    const option = makeAdminOption();
    get.mockResolvedValue({ data: option, response: { status: 200 } });
    const { wrapper } = setup();

    const { result } = renderHook(() => useOption(option.id), { wrapper });
    await waitFor(() => expect(result.current.data?.id).toBe(option.id));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/options/{id}', {
      params: { path: { id: option.id } },
    });
  });

  it('does not fetch without an id', () => {
    const { wrapper } = setup();

    renderHook(() => useOption(undefined), { wrapper });

    expect(get).not.toHaveBeenCalled();
  });
});

describe('options writes', () => {
  it('creates an option', async () => {
    const option = makeAdminOption({ status: 'DRAFT' });
    post.mockResolvedValue({ data: option, response: { status: 201 } });
    const body = makeCreateBody();

    await expect(createOption(createWriteGate(), body)).resolves.toEqual(
      option,
    );
    expect(post).toHaveBeenCalledWith('/api/v1/admin/options', { body });
  });

  it('sends a create once and rejects when the network fails', async () => {
    post.mockRejectedValue(new Error('offline'));
    const option = makeAdminOption();

    await expect(
      createOption(createWriteGate(), makeCreateBody()),
    ).rejects.toMatchObject({ status: 0 });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('updates with the revision', async () => {
    const option = makeAdminOption();
    patch.mockResolvedValue({ data: option, response: { status: 200 } });
    const body = { priceCents: 1000, revision: option.revision };

    await updateOption(createWriteGate(), option.id, body);

    expect(patch).toHaveBeenCalledWith('/api/v1/admin/options/{id}', {
      params: { path: { id: option.id } },
      body,
    });
  });

  it('surfaces a stale revision on update', async () => {
    const { status, body } = adminErrors.staleRevision();
    patch.mockResolvedValue({ error: body, response: { status } });

    await expect(
      updateOption(createWriteGate(), 'o1', {
        revision: makeAdminOption().revision,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(
      deleteOption(createWriteGate(), 'o1'),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith('/api/v1/admin/options/{id}', {
      params: { path: { id: 'o1' } },
    });
  });

  it('sends the order with the kind', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const ids = makeAdminOptions().items.map((option) => option.id);

    await expect(
      reorderOptions(createWriteGate(), { kind: 'ENGINEERING', ids }),
    ).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledWith('/api/v1/admin/options/order', {
      body: { kind: 'ENGINEERING', ids },
    });
  });

  it('surfaces a rejected order', async () => {
    const { status, body } = makeAdminFailure(422, 'OPTION_SET_MISMATCH');
    put.mockResolvedValue({ error: body, response: { status } });

    await expect(
      reorderOptions(createWriteGate(), { kind: 'ADDITIONAL', ids: [] }),
    ).rejects.toMatchObject({
      status: 422,
      apiError: { code: 'OPTION_SET_MISMATCH' },
    });
  });

  it('posts the status change with the revision', async () => {
    const option = makeAdminOption();
    post.mockResolvedValue({ data: option, response: { status: 200 } });
    const body = { status: 'ARCHIVED' as const, revision: option.revision };

    await changeOptionStatus(createWriteGate(), option.id, body);

    expect(post).toHaveBeenCalledWith('/api/v1/admin/options/{id}/status', {
      params: { path: { id: option.id } },
      body,
    });
  });
});

describe('options mutations', () => {
  async function mountWithList<Write>(useWrite: () => Write) {
    get.mockResolvedValue({
      data: makeAdminOptions(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();
    const hook = renderHook(
      () => ({ list: useOptions('ENGINEERING'), write: useWrite() }),
      { wrapper },
    );
    await waitFor(() => expect(hook.result.current.list.data).toBeDefined());
    expect(get).toHaveBeenCalledTimes(1);
    return { queryClient, result: hook.result };
  }

  it('refetches after create', async () => {
    const option = makeAdminOption();
    post.mockResolvedValue({ data: option, response: { status: 201 } });
    const { result } = await mountWithList(useCreateOption);

    await act(async () => {
      await result.current.write.mutateAsync(makeCreateBody());
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after update', async () => {
    const option = makeAdminOption();
    patch.mockResolvedValue({ data: option, response: { status: 200 } });
    const { result } = await mountWithList(useUpdateOption);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: option.id,
        body: { revision: option.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after a status change', async () => {
    const option = makeAdminOption();
    post.mockResolvedValue({ data: option, response: { status: 200 } });
    const { result } = await mountWithList(useChangeOptionStatus);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: option.id,
        body: { status: 'ARCHIVED', revision: option.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after reordering', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const { result } = await mountWithList(useReorderOptions);
    const ids = makeAdminOptions()
      .items.map((option) => option.id)
      .reverse();

    await act(async () => {
      await result.current.write.mutateAsync({ kind: 'ENGINEERING', ids });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('drops the item cache and refetches after delete', async () => {
    const option = makeAdminOption();
    del.mockResolvedValue({ response: { status: 204 } });
    const { queryClient, result } = await mountWithList(useDeleteOption);
    queryClient.setQueryData(
      adminKeys.area('options', 'item', option.id),
      option,
    );

    await act(async () => {
      await result.current.write.mutateAsync(option.id);
    });

    expect(
      queryClient.getQueryData(adminKeys.area('options', 'item', option.id)),
    ).toBeUndefined();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
