import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors } from '@/test/fixtures/admin/errors';
import {
  makeManualExchangeRate,
  makeNbuExchangeRate,
  makeStaleExchangeRate,
} from '@/test/fixtures/admin/exchange-rate';
import { createTestQueryClient } from '@/test/render-with-providers';
import {
  clearManualExchangeRate,
  fetchExchangeRate,
  setManualExchangeRate,
  useClearManualExchangeRate,
  useExchangeRate,
  useSetManualExchangeRate,
} from './exchange-rate';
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

describe('exchange rate', () => {
  it('reads the current status', async () => {
    get.mockResolvedValue({
      data: makeStaleExchangeRate(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useExchangeRate(), { wrapper });
    await waitFor(() => expect(result.current.data?.lastError).not.toBeNull());

    expect(get).toHaveBeenCalledWith('/api/v1/admin/pricing/exchange-rate');
    expect(
      queryClient.getQueryData(adminKeys.area('pricing', 'exchange-rate')),
    ).toBeDefined();
  });

  it('rejects an unauthenticated read', async () => {
    const { status, body } = adminErrors.unauthenticated();
    get.mockResolvedValue({ error: body, response: { status } });

    await expect(fetchExchangeRate()).rejects.toMatchObject({ status: 401 });
  });

  it('sets the manual rate', async () => {
    put.mockResolvedValue({
      data: makeManualExchangeRate(),
      response: { status: 200 },
    });

    await expect(
      setManualExchangeRate(createWriteGate(), { rate: '42.0000' }),
    ).resolves.toEqual(makeManualExchangeRate());
    expect(put).toHaveBeenCalledWith(
      '/api/v1/admin/pricing/exchange-rate/manual',
      { body: { rate: '42.0000' } },
    );
  });

  it('clears the manual rate', async () => {
    del.mockResolvedValue({
      data: makeNbuExchangeRate(),
      response: { status: 200 },
    });

    await expect(clearManualExchangeRate(createWriteGate())).resolves.toEqual(
      makeNbuExchangeRate(),
    );
    expect(del).toHaveBeenCalledWith(
      '/api/v1/admin/pricing/exchange-rate/manual',
    );
  });

  it('surfaces a rejected manual rate', async () => {
    const { status, body } = adminErrors.validation();
    put.mockResolvedValue({ error: body, response: { status } });

    await expect(
      setManualExchangeRate(createWriteGate(), { rate: '0' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('stores the returned status and refetches after setting', async () => {
    get.mockResolvedValue({
      data: makeNbuExchangeRate(),
      response: { status: 200 },
    });
    put.mockResolvedValue({
      data: makeManualExchangeRate(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(
      () => ({ status: useExchangeRate(), write: useSetManualExchangeRate() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.status.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync({ rate: '42.0000' });
    });

    expect(
      queryClient.getQueryData(adminKeys.area('pricing', 'exchange-rate')),
    ).toBeDefined();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('refetches after clearing', async () => {
    get.mockResolvedValue({
      data: makeManualExchangeRate(),
      response: { status: 200 },
    });
    del.mockResolvedValue({
      data: makeNbuExchangeRate(),
      response: { status: 200 },
    });
    const { wrapper } = setup();

    const { result } = renderHook(
      () => ({
        status: useExchangeRate(),
        write: useClearManualExchangeRate(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.status.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync();
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
