import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { createWriteGate } from '@/lib/api/write';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { adminErrors, makeAdminFailure } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminRule, makeAdminRules } from '@/test/fixtures/admin/rules';
import { createTestQueryClient } from '@/test/render-with-providers';
import { toAdminError } from './errors';
import { adminKeys } from './keys';
import {
  createRule,
  deleteRule,
  previewRule,
  reorderRules,
  updateRule,
  useReorderRules,
  useRule,
  useRules,
  validateFormulas,
} from './rules';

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

describe('rules', () => {
  it('lists rules with the categories that have none', async () => {
    const rules = makeAdminRules();
    get.mockResolvedValue({
      data: rules,
      response: { status: 200 },
    });
    const { queryClient, wrapper } = setup();

    const { result } = renderHook(() => useRules(), { wrapper });
    await waitFor(() =>
      expect(result.current.data?.items).toHaveLength(rules.items.length),
    );

    expect(get).toHaveBeenCalledWith('/api/v1/admin/pricing/rules');
    expect(result.current.data?.categoriesWithoutRule.length).toBeGreaterThan(
      0,
    );
    expect(
      queryClient.getQueryData(adminKeys.area('pricing', 'rules')),
    ).toBeDefined();
  });

  it('selects one rule from the list', async () => {
    get.mockResolvedValue({
      data: makeAdminRules(),
      response: { status: 200 },
    });
    const { wrapper } = setup();

    const { result } = renderHook(() => useRule(adminIds.rules.orphan), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data?.orphaned).toBe(true));
  });

  it('creates a rule', async () => {
    const rule = makeAdminRule();
    post.mockResolvedValue({ data: rule, response: { status: 201 } });
    const body = {
      level: rule.level,
      categoryId: rule.categoryId,
      name: rule.name,
      costFormula: rule.costFormula,
      baseComponent: false,
    };

    await expect(createRule(createWriteGate(), body)).resolves.toEqual(rule);
    expect(post).toHaveBeenCalledWith('/api/v1/admin/pricing/rules', { body });
  });

  it('maps a duplicate rule and an invalid formula', async () => {
    post.mockResolvedValueOnce({
      error: { error: { code: 'RULE_EXISTS' } },
      response: { status: 409 },
    });
    const body = {
      level: 'CATEGORY' as const,
      name: { en: 'x', uk: 'x' },
      costFormula: '1',
      baseComponent: false,
    };
    const failure = await createRule(createWriteGate(), body).catch(
      (error) => error,
    );
    expect(toAdminError(failure)).toEqual({
      kind: 'other',
      code: 'RULE_EXISTS',
    });

    const errors = [
      { formula: 'cost', code: 'UNKNOWN_VARIABLE', position: 0, length: 1 },
    ];
    const invalid = makeAdminFailure(422, 'FORMULA_INVALID', {
      params: { errors },
    });
    post.mockResolvedValueOnce({
      error: invalid.body,
      response: { status: 422 },
    });
    const formulaFailure = await createRule(createWriteGate(), body).catch(
      (error) => error,
    );
    expect(toAdminError(formulaFailure)).toEqual({ kind: 'formula', errors });
  });

  it('updates with the revision and surfaces a stale one', async () => {
    const rule = makeAdminRule();
    patch.mockResolvedValueOnce({ data: rule, response: { status: 200 } });
    const body = { costFormula: 'quantity * 2', revision: rule.revision };

    await updateRule(createWriteGate(), rule.id, body);
    expect(patch).toHaveBeenCalledWith('/api/v1/admin/pricing/rules/{id}', {
      params: { path: { id: rule.id } },
      body,
    });

    const stale = adminErrors.staleRevision();
    patch.mockResolvedValueOnce({
      error: stale.body,
      response: { status: stale.status },
    });
    const failure = await updateRule(createWriteGate(), rule.id, body).catch(
      (error) => error,
    );
    expect(toAdminError(failure)).toEqual({ kind: 'stale' });
  });

  it('deletes a rule', async () => {
    del.mockResolvedValue({ response: { status: 204 } });

    await expect(
      deleteRule(createWriteGate(), adminIds.rules.orphan),
    ).resolves.toBeUndefined();
    expect(del).toHaveBeenCalledWith('/api/v1/admin/pricing/rules/{id}', {
      params: { path: { id: adminIds.rules.orphan } },
    });
  });

  it('sends the order and refetches the rules', async () => {
    get.mockResolvedValue({
      data: makeAdminRules(),
      response: { status: 200 },
    });
    put.mockResolvedValue({ response: { status: 204 } });
    const ids = makeAdminRules().items.map((rule) => rule.id);
    const { wrapper } = setup();

    await reorderRules(createWriteGate(), { ids });
    expect(put).toHaveBeenCalledWith('/api/v1/admin/pricing/rules/order', {
      body: { ids },
    });

    const { result } = renderHook(
      () => ({ list: useRules(), write: useReorderRules() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data).toBeDefined());

    await act(async () => {
      await result.current.write.mutateAsync({ ids: [...ids].reverse() });
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('validates formulas without a write gate', async () => {
    const data = {
      valid: true,
      coefficientKeys: ['labor_per_sqm'],
      errors: [],
    };
    post.mockResolvedValue({ data, response: { status: 200 } });
    const body = { level: 'CATEGORY' as const, costFormula: 'quantity' };

    await expect(validateFormulas(body)).resolves.toEqual(data);
    expect(post).toHaveBeenCalledWith(
      '/api/v1/admin/pricing/formulas/validate',
      { body },
    );
  });

  it('previews a rule and maps a failed preview', async () => {
    const data = {
      quantity: 10,
      amountCents: 1000,
      laborCents: null,
      variables: {},
      coefficients: {},
      error: null,
    };
    post.mockResolvedValueOnce({ data, response: { status: 200 } });
    const body = {
      level: 'OBJECT' as const,
      costFormula: '1000',
      sample: {
        object: {
          scope: 'FULL' as const,
          totalAreaSqm: 50,
          balconyAreaSqm: 0,
          balconyTiles: false,
          finishLevel: 'ROUGH' as const,
          roomsCount: 1,
          bathroomsCount: 1,
          roomsFloorArea: 50,
          roomsWallArea: 100,
          roomsPerimeter: 30,
          wetRoomsCount: 1,
        },
      },
    };

    await expect(previewRule(body)).resolves.toEqual(data);
    expect(post).toHaveBeenCalledWith('/api/v1/admin/pricing/rules/preview', {
      body,
    });

    const invalid = makeAdminFailure(422, 'FORMULA_INVALID', {
      params: { errors: [] },
    });
    post.mockResolvedValueOnce({
      error: invalid.body,
      response: { status: 422 },
    });
    const failure = await previewRule(body).catch((error) => error);
    expect(toAdminError(failure)).toEqual({ kind: 'formula', errors: [] });
  });
});
