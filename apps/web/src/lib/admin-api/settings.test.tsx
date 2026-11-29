import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { makeAdminSettings } from '@/test/fixtures/admin/settings';
import { createTestQueryClient } from '@/test/render-with-providers';
import { toAdminError } from './errors';
import { adminKeys } from './keys';
import {
  fetchSettings,
  updateSettings,
  useSettings,
  useUpdateSettings,
} from './settings';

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
const patch = mocked(api.PATCH);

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

describe('settings', () => {
  it('reads the settings under the settings key', async () => {
    get.mockResolvedValue({
      data: makeAdminSettings(),
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useSettings(), { wrapper });
    await waitFor(() =>
      expect(result.current.data?.calculationValidityDays).toBe(30),
    );

    expect(get).toHaveBeenCalledWith('/api/v1/admin/projects/settings');
    expect(
      queryClient.getQueryData(adminKeys.area('settings', 'projects')),
    ).toBeDefined();
  });

  it('rejects an unauthenticated read', async () => {
    const { status, body } = adminErrors.unauthenticated();
    get.mockResolvedValue({ error: body, response: { status } });

    await expect(fetchSettings()).rejects.toMatchObject({ status: 401 });
  });

  it('patches with the revision', async () => {
    const settings = makeAdminSettings();
    patch.mockResolvedValue({ data: settings, response: { status: 200 } });
    const body = { calculationValidityDays: 60, revision: settings.revision };

    await expect(updateSettings(createWriteGate(), body)).resolves.toEqual(
      settings,
    );
    expect(patch).toHaveBeenCalledWith('/api/v1/admin/projects/settings', {
      body,
    });
  });

  it('maps a stale revision and a demo restriction', async () => {
    const stale = adminErrors.staleRevision();
    patch.mockResolvedValueOnce({
      error: stale.body,
      response: { status: stale.status },
    });
    const body = { calculationValidityDays: 60, revision: 'r' };
    const staleFailure = await updateSettings(createWriteGate(), body).catch(
      (error) => error,
    );
    expect(toAdminError(staleFailure)).toEqual({ kind: 'stale' });

    const demo = adminErrors.demoForbidden('projects-settings');
    patch.mockResolvedValueOnce({
      error: demo.body,
      response: { status: demo.status },
    });
    const demoFailure = await updateSettings(createWriteGate(), body).catch(
      (error) => error,
    );
    expect(toAdminError(demoFailure)).toEqual({
      kind: 'demoForbidden',
      action: 'projects-settings',
    });
  });

  it('stores the saved settings and refetches', async () => {
    const saved = makeAdminSettings({ calculationValidityDays: 60 });
    get
      .mockResolvedValueOnce({
        data: makeAdminSettings(),
        response: { status: 200 },
      })
      .mockResolvedValue({ data: saved, response: { status: 200 } });
    patch.mockResolvedValue({ data: saved, response: { status: 200 } });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(
      () => ({ read: useSettings(), write: useUpdateSettings() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.read.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync({
        calculationValidityDays: 60,
        revision: saved.revision,
      });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(
      queryClient.getQueryData(adminKeys.area('settings', 'projects')),
    ).toEqual(saved);
  });
});
