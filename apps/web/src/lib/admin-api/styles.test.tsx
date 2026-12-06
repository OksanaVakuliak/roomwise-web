import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminStyle, makeAdminStyles } from '@/test/fixtures/admin/styles';
import { createTestQueryClient } from '@/test/render-with-providers';
import { adminKeys } from './keys';
import {
  changeStyleStatus,
  createStyle,
  deleteStyle,
  reorderStyles,
  setStyleDefaultMaterials,
  updateStyle,
  useChangeStyleStatus,
  useCreateStyle,
  useDeleteStyle,
  useReorderStyles,
  useSetStyleDefaultMaterials,
  useStyle,
  useStyles,
  useUpdateStyle,
} from './styles';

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

describe('styles queries', () => {
  it('lists styles under the styles key', async () => {
    get.mockResolvedValue({
      data: makeAdminStyles(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useStyles(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/styles');
    expect(
      queryClient.getQueryData(adminKeys.area('styles', 'list')),
    ).toBeDefined();
  });

  it('fetches one style with its pairs', async () => {
    const style = makeAdminStyle();
    get.mockResolvedValue({ data: style, response: { status: 200 } });
    const { wrapper } = setup();

    const { result } = renderHook(() => useStyle(style.id), { wrapper });
    await waitFor(() => expect(result.current.data?.pairs).toHaveLength(4));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/styles/{id}', {
      params: { path: { id: style.id } },
    });
  });

  it('does not fetch without an id', () => {
    const { wrapper } = setup();

    renderHook(() => useStyle(undefined), { wrapper });

    expect(get).not.toHaveBeenCalled();
  });
});

describe('styles writes', () => {
  it('creates a style', async () => {
    const style = makeAdminStyle({ status: 'DRAFT' });
    post.mockResolvedValue({ data: style, response: { status: 201 } });
    const body = { name: style.name, description: style.description };

    await expect(createStyle(createWriteGate(), body)).resolves.toEqual(style);
    expect(post).toHaveBeenCalledWith('/api/v1/admin/styles', { body });
  });

  it('sends a create once and rejects when the network fails', async () => {
    post.mockRejectedValue(new Error('offline'));

    await expect(
      createStyle(createWriteGate(), {
        name: { en: 'Loft', uk: 'Loft' },
        description: { en: 'Industrial', uk: 'Industrial' },
      }),
    ).rejects.toMatchObject({ status: 0 });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('updates with the revision', async () => {
    const style = makeAdminStyle();
    patch.mockResolvedValue({ data: style, response: { status: 200 } });
    const body = { imageId: null, revision: style.revision };

    await updateStyle(createWriteGate(), style.id, body);

    expect(patch).toHaveBeenCalledWith('/api/v1/admin/styles/{id}', {
      params: { path: { id: style.id } },
      body,
    });
  });

  it('surfaces a missing image on update', async () => {
    const { status, body } = makeAdminFailure(422, 'STYLE_IMAGE_MISSING');
    patch.mockResolvedValue({ error: body, response: { status } });

    await expect(
      updateStyle(createWriteGate(), 's1', {
        imageId: null,
        revision: adminIds.styles.modern,
      }),
    ).rejects.toMatchObject({
      status: 422,
      apiError: { code: 'STYLE_IMAGE_MISSING' },
    });
  });

  it('deletes on an empty 204', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(deleteStyle(createWriteGate(), 's1')).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith('/api/v1/admin/styles/{id}', {
      params: { path: { id: 's1' } },
    });
  });

  it('sends the order', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const styleIds = makeAdminStyles().items.map((style) => style.id);

    await expect(
      reorderStyles(createWriteGate(), { styleIds }),
    ).resolves.toBeUndefined();
    expect(put).toHaveBeenCalledWith('/api/v1/admin/styles/order', {
      body: { styleIds },
    });
  });

  it('surfaces a style set mismatch on reorder', async () => {
    const { status, body } = makeAdminFailure(422, 'STYLE_SET_MISMATCH');
    put.mockResolvedValue({ error: body, response: { status } });

    await expect(
      reorderStyles(createWriteGate(), { styleIds: [] }),
    ).rejects.toMatchObject({
      status: 422,
      apiError: { code: 'STYLE_SET_MISMATCH' },
    });
  });

  it('posts the status change with the revision', async () => {
    const style = makeAdminStyle();
    post.mockResolvedValue({ data: style, response: { status: 200 } });
    const body = { status: 'PUBLISHED' as const, revision: style.revision };

    await changeStyleStatus(createWriteGate(), style.id, body);

    expect(post).toHaveBeenCalledWith('/api/v1/admin/styles/{id}/status', {
      params: { path: { id: style.id } },
      body,
    });
  });

  it('surfaces a stale revision on a status change', async () => {
    const { status, body } = adminErrors.staleRevision();
    post.mockResolvedValue({ error: body, response: { status } });

    await expect(
      changeStyleStatus(createWriteGate(), 's1', {
        status: 'ARCHIVED',
        revision: adminIds.styles.modern,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('puts the default materials matrix with the revision', async () => {
    const style = makeAdminStyle();
    put.mockResolvedValue({ data: style, response: { status: 200 } });
    const body = {
      items: [
        {
          roomTypeId: adminIds.roomTypes.BEDROOM,
          categoryId: adminIds.categories.flooring,
          productId: null,
        },
      ],
      revision: style.revision,
    };

    await expect(
      setStyleDefaultMaterials(createWriteGate(), style.id, body),
    ).resolves.toEqual(style);
    expect(put).toHaveBeenCalledWith(
      '/api/v1/admin/styles/{id}/default-materials',
      { params: { path: { id: style.id } }, body },
    );
  });
});

describe('styles mutations', () => {
  async function mountWithList<Write>(useWrite: () => Write) {
    get.mockResolvedValue({
      data: makeAdminStyles(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();
    const hook = renderHook(() => ({ list: useStyles(), write: useWrite() }), {
      wrapper,
    });
    await waitFor(() => expect(hook.result.current.list.data).toBeDefined());
    expect(get).toHaveBeenCalledTimes(1);
    return { queryClient, result: hook.result };
  }

  it('refetches after create', async () => {
    post.mockResolvedValue({
      data: makeAdminStyle(),
      response: { status: 201 },
    });
    const { result } = await mountWithList(useCreateStyle);

    await act(async () => {
      await result.current.write.mutateAsync({
        name: { en: 'A', uk: 'A' },
        description: { en: 'B', uk: 'B' },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after update', async () => {
    const style = makeAdminStyle();
    patch.mockResolvedValue({ data: style, response: { status: 200 } });
    const { result } = await mountWithList(useUpdateStyle);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: style.id,
        body: { revision: style.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after a status change', async () => {
    const style = makeAdminStyle();
    post.mockResolvedValue({ data: style, response: { status: 200 } });
    const { result } = await mountWithList(useChangeStyleStatus);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: style.id,
        body: { status: 'ARCHIVED', revision: style.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after saving default materials', async () => {
    const style = makeAdminStyle();
    put.mockResolvedValue({ data: style, response: { status: 200 } });
    const { result } = await mountWithList(useSetStyleDefaultMaterials);

    await act(async () => {
      await result.current.write.mutateAsync({
        id: style.id,
        body: { items: [], revision: style.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after reordering', async () => {
    put.mockResolvedValue({ response: { status: 204 } });
    const { result } = await mountWithList(useReorderStyles);
    const styleIds = makeAdminStyles()
      .items.map((style) => style.id)
      .reverse();

    await act(async () => {
      await result.current.write.mutateAsync({ styleIds });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('drops the item cache and refetches after delete', async () => {
    const style = makeAdminStyle();
    del.mockResolvedValue({ response: { status: 204 } });
    const { queryClient, result } = await mountWithList(useDeleteStyle);
    queryClient.setQueryData(adminKeys.area('styles', 'item', style.id), style);

    await act(async () => {
      await result.current.write.mutateAsync(style.id);
    });

    expect(
      queryClient.getQueryData(adminKeys.area('styles', 'item', style.id)),
    ).toBeUndefined();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
