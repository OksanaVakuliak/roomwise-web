import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import {
  makeAdminPackageItem,
  makeAdminPackageItems,
} from '@/test/fixtures/admin/engineering';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { createTestQueryClient } from '@/test/render-with-providers';
import {
  changePackageItemStatus,
  createPackageItem,
  deletePackageItem,
  reorderPackageItems,
  updatePackageItem,
  useChangePackageItemStatus,
  useCreatePackageItem,
  useDeletePackageItem,
  usePackageItems,
  useReorderPackageItems,
  useUpdatePackageItem,
} from './engineering';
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

describe('package items queries', () => {
  it('lists package items under the engineering key', async () => {
    get.mockResolvedValue({
      data: makeAdminPackageItems(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => usePackageItems(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/engineering/package-items');
    expect(
      queryClient.getQueryData(adminKeys.area('engineering', 'list')),
    ).toBeDefined();
  });
});

describe('package items writes', () => {
  it('creates a package item', async () => {
    const item = makeAdminPackageItem({ status: 'DRAFT' });
    post.mockResolvedValue({ data: item, response: { status: 201 } });
    const body = {
      name: item.name,
      description: item.description,
      includedInBase: true,
    };

    await expect(createPackageItem(createWriteGate(), body)).resolves.toEqual(
      item,
    );
    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items',
      { body },
    );
  });

  it('sends a create once and rejects when the network fails', async () => {
    post.mockRejectedValue(new Error('offline'));

    await expect(
      createPackageItem(createWriteGate(), {
        name: { en: 'A', uk: 'A' },
        description: { en: 'B', uk: 'B' },
        includedInBase: true,
      }),
    ).rejects.toMatchObject({ status: 0 });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('updates with the revision', async () => {
    const item = makeAdminPackageItem();
    patch.mockResolvedValue({ data: item, response: { status: 200 } });
    const body = { priceCents: null, revision: item.revision };

    await updatePackageItem(createWriteGate(), item.id, body);

    expect(patch).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/{id}',
      { params: { path: { id: item.id } }, body },
    );
  });

  it('surfaces a stale revision on update', async () => {
    const { status, body } = adminErrors.staleRevision();
    patch.mockResolvedValue({ error: body, response: { status } });

    await expect(
      updatePackageItem(createWriteGate(), 'p1', {
        revision: makeAdminPackageItem().revision,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(
      deletePackageItem(createWriteGate(), 'p1'),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/{id}',
      { params: { path: { id: 'p1' } } },
    );
  });

  it('sends the order', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const ids = makeAdminPackageItems().items.map((item) => item.id);

    await expect(
      reorderPackageItems(createWriteGate(), { ids }),
    ).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/order',
      { body: { ids } },
    );
  });

  it('surfaces a rejected order', async () => {
    const { status, body } = makeAdminFailure(422, 'PACKAGE_ITEM_SET_MISMATCH');
    put.mockResolvedValue({ error: body, response: { status } });

    await expect(
      reorderPackageItems(createWriteGate(), { ids: [] }),
    ).rejects.toMatchObject({
      status: 422,
      apiError: { code: 'PACKAGE_ITEM_SET_MISMATCH' },
    });
  });

  it('posts the status change with the revision', async () => {
    const item = makeAdminPackageItem();
    post.mockResolvedValue({ data: item, response: { status: 200 } });
    const body = { status: 'ARCHIVED' as const, revision: item.revision };

    await changePackageItemStatus(createWriteGate(), item.id, body);

    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/engineering/package-items/{id}/status',
      { params: { path: { id: item.id } }, body },
    );
  });
});

describe('package items mutations', () => {
  async function mountWithList<Write>(useWrite: () => Write) {
    get.mockResolvedValue({
      data: makeAdminPackageItems(),
      response: { status: 200 },
    });
    const { wrapper } = setup();
    const hook = renderHook(
      () => ({ list: usePackageItems(), write: useWrite() }),
      { wrapper },
    );
    await waitFor(() => expect(hook.result.current.list.data).toBeDefined());
    expect(get).toHaveBeenCalledTimes(1);
    return hook.result;
  }

  it('refetches after create', async () => {
    post.mockResolvedValue({
      data: makeAdminPackageItem(),
      response: { status: 201 },
    });
    const result = await mountWithList(useCreatePackageItem);

    await act(async () => {
      await result.current.write.mutateAsync({
        name: { en: 'A', uk: 'A' },
        description: { en: 'B', uk: 'B' },
        includedInBase: true,
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after update', async () => {
    const item = makeAdminPackageItem();
    patch.mockResolvedValue({ data: item, response: { status: 200 } });
    const result = await mountWithList(useUpdatePackageItem);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: item.id,
        body: { revision: item.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after a status change', async () => {
    const item = makeAdminPackageItem();
    post.mockResolvedValue({ data: item, response: { status: 200 } });
    const result = await mountWithList(useChangePackageItemStatus);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: item.id,
        body: { status: 'ARCHIVED', revision: item.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after reordering', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const result = await mountWithList(useReorderPackageItems);
    const ids = makeAdminPackageItems()
      .items.map((item) => item.id)
      .reverse();

    await act(async () => {
      await result.current.write.mutateAsync({ ids });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after delete', async () => {
    del.mockResolvedValue({ response: { status: 204 } });
    const result = await mountWithList(useDeletePackageItem);

    await act(async () => {
      await result.current.write.mutateAsync(makeAdminPackageItem().id);
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
