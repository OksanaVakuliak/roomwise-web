import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import {
  makeAdminCoefficient,
  makeAdminCoefficients,
} from '@/test/fixtures/admin/coefficients';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { createTestQueryClient } from '@/test/render-with-providers';
import {
  createCoefficient,
  deleteCoefficient,
  fetchCoefficients,
  updateCoefficient,
  useCoefficient,
  useCoefficients,
  useDeleteCoefficient,
  useUpdateCoefficient,
} from './coefficients';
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

describe('coefficients', () => {
  it('lists all coefficients with their usage', async () => {
    get.mockResolvedValue({
      data: makeAdminCoefficients(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useCoefficients(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(5));

    expect(get).toHaveBeenCalledWith('/api/v1/admin/pricing/coefficients', {
      params: { query: {} },
    });
    expect(result.current.data?.[3]?.usedByOptions).toHaveLength(1);
    expect(
      queryClient.getQueryData(
        adminKeys.area('pricing', 'coefficients', 'all'),
      ),
    ).toBeDefined();
  });

  it('filters by group under its own key', async () => {
    get.mockResolvedValue({
      data: makeAdminCoefficients(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useCoefficients('LABOR'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(get).toHaveBeenCalledWith('/api/v1/admin/pricing/coefficients', {
      params: { query: { group: 'LABOR' } },
    });
    expect(
      queryClient.getQueryData(
        adminKeys.area('pricing', 'coefficients', 'LABOR'),
      ),
    ).toBeDefined();
  });

  it('selects one coefficient from the list', async () => {
    get.mockResolvedValue({
      data: makeAdminCoefficients(),
      response: { status: 200 },
    });
    const { wrapper } = setup();

    const { result } = renderHook(
      () => useCoefficient(adminIds.coefficients.puttyLayers),
      { wrapper },
    );
    await waitFor(() => expect(result.current.data?.key).toBe('PUTTY_LAYERS'));
  });

  it('does not fetch a coefficient without an id', () => {
    const { wrapper } = setup();
    renderHook(() => useCoefficient(undefined), { wrapper });
    expect(get).not.toHaveBeenCalled();
  });

  it('rejects a failed list', async () => {
    const { status, body } = adminErrors.unauthenticated();
    get.mockResolvedValue({ error: body, response: { status } });

    await expect(fetchCoefficients()).rejects.toMatchObject({ status: 401 });
  });

  it('creates a coefficient', async () => {
    const coefficient = makeAdminCoefficient();
    post.mockResolvedValue({ data: coefficient, response: { status: 201 } });
    const body = {
      key: coefficient.key,
      name: coefficient.name,
      value: coefficient.value,
      unit: coefficient.unit,
      group: coefficient.group,
    };

    await expect(createCoefficient(createWriteGate(), body)).resolves.toEqual(
      coefficient,
    );
    expect(post).toHaveBeenCalledWith('/api/v1/admin/pricing/coefficients', {
      body,
    });
  });

  it('surfaces a taken key', async () => {
    post.mockResolvedValue({
      error: { error: { code: 'KEY_TAKEN' } },
      response: { status: 409 },
    });

    await expect(
      createCoefficient(createWriteGate(), {
        key: 'X',
        name: { en: 'x', uk: 'x' },
        value: 1,
        unit: { en: 'x', uk: 'x' },
        group: 'LABOR',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('updates with the revision and surfaces a stale one', async () => {
    const coefficient = makeAdminCoefficient();
    patch.mockResolvedValueOnce({
      data: coefficient,
      response: { status: 200 },
    });
    const body = { value: 13, revision: coefficient.revision };

    await updateCoefficient(createWriteGate(), coefficient.id, body);
    expect(patch).toHaveBeenCalledWith(
      '/api/v1/admin/pricing/coefficients/{id}',
      { params: { path: { id: coefficient.id } }, body },
    );

    const stale = adminErrors.staleRevision();
    patch.mockResolvedValueOnce({
      error: stale.body,
      response: { status: stale.status },
    });
    await expect(
      updateCoefficient(createWriteGate(), coefficient.id, body),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('deletes and surfaces the usage that blocks it', async () => {
    del.mockResolvedValueOnce({ response: { status: 204 } });
    await expect(
      deleteCoefficient(createWriteGate(), adminIds.coefficients.unusedExtra),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/pricing/coefficients/{id}',
      { params: { path: { id: adminIds.coefficients.unusedExtra } } },
    );

    const inUse = adminErrors.coefficientInUse();
    del.mockResolvedValueOnce({
      error: inUse.body,
      response: { status: inUse.status },
    });
    await expect(
      deleteCoefficient(createWriteGate(), adminIds.coefficients.laborRate),
    ).rejects.toMatchObject({
      status: 409,
      apiError: { code: 'COEFFICIENT_IN_USE' },
    });
  });

  it('refetches the pricing area after an update', async () => {
    const coefficient = makeAdminCoefficient();
    get.mockResolvedValue({
      data: makeAdminCoefficients(),
      response: { status: 200 },
    });
    patch.mockResolvedValue({ data: coefficient, response: { status: 200 } });
    const { wrapper } = setup();

    const { result } = renderHook(
      () => ({ list: useCoefficients(), write: useUpdateCoefficient() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync({
        id: coefficient.id,
        body: { value: 20, revision: coefficient.revision },
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches the pricing area after a delete', async () => {
    get.mockResolvedValue({
      data: makeAdminCoefficients(),
      response: { status: 200 },
    });
    del.mockResolvedValue({ response: { status: 204 } });
    const { wrapper } = setup();

    const { result } = renderHook(
      () => ({ list: useCoefficients(), write: useDeleteCoefficient() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync(adminIds.coefficients.unusedExtra);
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
