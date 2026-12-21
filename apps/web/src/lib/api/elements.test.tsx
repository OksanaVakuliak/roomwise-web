import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetWarmup, selectWarmupStatus, useWarmup } from '@/lib/warmup';
import { makeElementCatalog } from '@/test/fixtures';
import { createTestQueryClient } from '@/test/render-with-providers';
import { catalogKeys, useRefreshCatalog } from './catalog';
import { ELEMENTS_PATH, useElementCatalog } from './elements';

const catalog = makeElementCatalog();
const ETAG = `W/"${catalog.version}"`;
const fetchMock = vi.fn();

function ok() {
  return new Response(JSON.stringify(catalog), {
    status: 200,
    headers: { ETag: ETAG },
  });
}

function failure(status: number, code: string) {
  return new Response(JSON.stringify({ error: { code } }), { status });
}

function setup() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    queryClient,
    ...renderHook(
      () => ({
        elements: useElementCatalog(),
        refresh: useRefreshCatalog(),
      }),
      { wrapper },
    ),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useElementCatalog', () => {
  it('loads the catalog only once the warm-up is ready', async () => {
    fetchMock.mockResolvedValue(ok());
    useWarmup.setState({ server: 'warming' });

    const { result } = setup();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.elements.data).toBeUndefined();

    act(() => useWarmup.setState({ server: 'ready' }));

    await waitFor(() => expect(result.current.elements.data).toEqual(catalog));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(ELEMENTS_PATH, {
      cache: 'no-store',
      headers: undefined,
    });
  });

  it('keeps the cached catalog on 304', async () => {
    fetchMock.mockResolvedValueOnce(ok());
    const { result } = setup();
    await waitFor(() => expect(result.current.elements.data).toEqual(catalog));
    const first = result.current.elements.data;
    fetchMock.mockResolvedValue(new Response(null, { status: 304 }));

    await act(async () => {
      await result.current.elements.refetch();
    });

    expect(fetchMock).toHaveBeenLastCalledWith(ELEMENTS_PATH, {
      cache: 'no-store',
      headers: { 'If-None-Match': ETAG },
    });
    expect(result.current.elements.isError).toBe(false);
    expect(result.current.elements.data).toBe(first);
  });

  it('is refreshed together with the rest of the catalog', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(ok()));
    const { result } = setup();
    await waitFor(() => expect(result.current.elements.data).toEqual(catalog));

    act(() => result.current.refresh());

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['a 404', () => Promise.resolve(failure(404, 'NOT_FOUND'))],
    ['a 500', () => Promise.resolve(failure(500, 'INTERNAL'))],
    ['a bare 503', () => Promise.resolve(new Response('', { status: 503 }))],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
    [
      'an invalid body',
      () => Promise.resolve(new Response('{"types":1}', { status: 200 })),
    ],
    [
      'a 304 without cached data',
      () => Promise.resolve(new Response(null, { status: 304 })),
    ],
  ])('stays empty and leaves the warm-up alone on %s', async (_, reply) => {
    fetchMock.mockImplementation(reply);

    const { result, queryClient } = setup();

    await waitFor(() => expect(result.current.elements.isError).toBe(true));
    expect(result.current.elements.data).toBeUndefined();
    expect(selectWarmupStatus(useWarmup.getState())).toBe('ready');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(catalogKeys.elements())).toBeUndefined();
  });
});
