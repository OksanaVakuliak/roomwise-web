import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import {
  makeAdminCoefficient,
  makeAdminCoefficients,
} from '@/test/fixtures/admin/coefficients';
import { adminUuid } from '@/test/fixtures/admin/ids';
import { makeRulePreviewCases } from '@/test/fixtures/admin/rule-previews';
import { createTestQueryClient } from '@/test/render-with-providers';
import {
  EMPTY_FORMULAS,
  type FormulaValues,
  formulaKindsFor,
} from './formula-kinds';
import { DEFAULT_PREVIEW_SAMPLE, toRuleSample } from './preview-sample';
import { type FormulaCheckInput, useFormulaCheck } from './use-formula-check';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const post = vi.mocked(api.POST) as unknown as ReturnType<typeof vi.fn>;

const coefficientsUrl = '/api/v1/admin/pricing/coefficients';
const validateUrl = '/api/v1/admin/pricing/formulas/validate';

const ok = (data: unknown) => ({ data, response: { status: 200 } });

const formulas = (values: Partial<FormulaValues>): FormulaValues => ({
  ...EMPTY_FORMULAS,
  ...values,
});

const categoryInput = (
  values: Partial<FormulaValues>,
  sample = DEFAULT_PREVIEW_SAMPLE,
): FormulaCheckInput => ({
  level: 'CATEGORY',
  values: formulas({
    quantity: 'floorArea',
    cost: 'quantity * price',
    ...values,
  }),
  sample,
});

async function setup(initial: FormulaCheckInput) {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = renderHook(
    (input: FormulaCheckInput) => useFormulaCheck(input),
    {
      wrapper,
      initialProps: initial,
    },
  );
  await waitFor(() =>
    expect(hook.result.current.coefficientsStatus).toBe('ready'),
  );
  return hook;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  get.mockImplementation((path: string) =>
    path === coefficientsUrl
      ? Promise.resolve(ok(makeAdminCoefficients()))
      : Promise.reject(new Error(`unexpected GET ${path}`)),
  );
});

describe('useFormulaCheck', () => {
  it('allows saving valid formulas', async () => {
    const { result } = await setup(
      categoryInput({ labor: 'quantity * coef.labor_per_sqm' }),
    );

    expect(result.current.errors).toEqual({
      quantity: [],
      cost: [],
      labor: [],
    });
    expect(result.current.previewProblem).toBeNull();
    expect(result.current.canSave).toBe(true);
  });

  it('shows only the formulas that the level has', async () => {
    const { result } = await setup({
      level: 'SURFACE',
      values: formulas({ cost: 'surfaceArea * coef.putty_layers' }),
      sample: DEFAULT_PREVIEW_SAMPLE,
    });

    expect(result.current.kinds).toEqual(['cost']);
    expect(formulaKindsFor('OBJECT')).toEqual(['cost']);
    expect(formulaKindsFor('MATERIAL_TYPE')).toEqual([
      'quantity',
      'cost',
      'labor',
    ]);
    expect(result.current.canSave).toBe(true);
  });

  it('reports the position of a client error and suggests the nearest name', async () => {
    const { result } = await setup(categoryInput({ cost: 'quantity * prise' }));

    expect(result.current.errors.cost).toEqual([
      {
        code: 'UNKNOWN_VARIABLE',
        position: 11,
        length: 5,
        params: { name: 'prise', suggestion: 'price' },
      },
    ]);
    expect(result.current.canSave).toBe(false);
  });

  it('suggests the nearest coefficient and function', async () => {
    const { result } = await setup(
      categoryInput({
        quantity: 'rond(floorArea)',
        labor: 'quantity * coef.labor_per_sqn',
      }),
    );

    expect(result.current.errors.quantity[0]).toMatchObject({
      code: 'UNKNOWN_FUNCTION',
      params: { name: 'rond', suggestion: 'round' },
    });
    expect(result.current.errors.labor[0]).toMatchObject({
      code: 'UNKNOWN_COEFFICIENT',
      params: { key: 'labor_per_sqn', suggestion: 'labor_per_sqm' },
    });
  });

  it('does not report an empty optional or untouched formula as an error', async () => {
    const { result } = await setup(categoryInput({ cost: '' }));

    expect(result.current.errors.cost).toEqual([]);
    expect(result.current.complete).toBe(false);
    expect(result.current.canSave).toBe(false);
    expect(result.current.preview).toBeNull();
  });

  it('merges server errors with client errors and drops them when a formula changes', async () => {
    const input = categoryInput({ cost: 'quantity * price' });
    const { result, rerender } = await setup(input);
    const serverError = {
      formula: 'cost',
      code: 'FORMULA_SYNTAX',
      position: 3,
      length: 1,
      params: { detail: 'server only' },
    };
    post.mockResolvedValueOnce(
      ok({ valid: false, coefficientKeys: [], errors: [serverError] }),
    );

    let valid: boolean | undefined;
    await act(async () => {
      valid = await result.current.checkOnServer();
    });

    expect(valid).toBe(false);
    expect(post).toHaveBeenCalledWith(validateUrl, {
      body: {
        level: 'CATEGORY',
        quantityFormula: 'floorArea',
        costFormula: 'quantity * price',
        laborFormula: null,
      },
    });
    expect(result.current.errors.cost).toEqual([
      {
        code: 'FORMULA_SYNTAX',
        position: 3,
        length: 1,
        params: { detail: 'server only' },
      },
    ]);
    expect(result.current.canSave).toBe(false);

    rerender(categoryInput({ cost: 'quantity * price + 1' }));
    expect(result.current.errors.cost).toEqual([]);
    expect(result.current.canSave).toBe(true);
  });

  it('drops a server unknown-coefficient error once the coefficient exists', async () => {
    const { result } = await setup(
      categoryInput({ cost: 'quantity * coef.later_added' }),
    );
    const [clientError] = result.current.errors.cost;
    expect(clientError.code).toBe('UNKNOWN_COEFFICIENT');
    post.mockResolvedValueOnce(
      ok({
        valid: false,
        coefficientKeys: [],
        errors: [{ formula: 'cost', ...clientError }],
      }),
    );
    await act(async () => {
      await result.current.checkOnServer();
    });
    expect(result.current.canSave).toBe(false);

    const base = makeAdminCoefficients();
    get.mockImplementation((path: string) =>
      path === coefficientsUrl
        ? Promise.resolve(
            ok({
              ...base,
              items: [
                ...base.items,
                makeAdminCoefficient({
                  id: adminUuid(991),
                  key: 'later_added',
                }),
              ],
            }),
          )
        : Promise.reject(new Error(`unexpected GET ${path}`)),
    );
    await act(async () => {
      result.current.retryCoefficients();
    });

    await waitFor(() => expect(result.current.errors.cost).toEqual([]));
    expect(result.current.canSave).toBe(true);
  });

  it('shows errors that the server returned when saving and shifts them for whitespace', async () => {
    const { result, rerender } = await setup(
      categoryInput({ cost: '\n  quantity * price ' }),
    );

    act(() => {
      result.current.applyServerErrors([
        { formula: 'cost', code: 'FORMULA_SYNTAX', position: 3, length: 1 },
      ]);
    });

    expect(result.current.errors.cost).toEqual([
      { code: 'FORMULA_SYNTAX', position: 6, length: 1 },
    ]);
    expect(result.current.canSave).toBe(false);

    rerender(categoryInput({ cost: 'quantity * price' }));
    expect(result.current.errors.cost).toEqual([]);
  });

  it('sends trimmed formulas and keeps server error positions aligned with the field', async () => {
    const { result } = await setup(
      categoryInput({
        quantity: '  floorArea ',
        cost: '\n  quantity * price ',
      }),
    );
    post.mockResolvedValueOnce(
      ok({
        valid: false,
        coefficientKeys: [],
        errors: [
          { formula: 'cost', code: 'FORMULA_SYNTAX', position: 3, length: 1 },
        ],
      }),
    );

    await act(async () => {
      await result.current.checkOnServer();
    });

    expect(post).toHaveBeenCalledWith(validateUrl, {
      body: {
        level: 'CATEGORY',
        quantityFormula: 'floorArea',
        costFormula: 'quantity * price',
        laborFormula: null,
      },
    });
    expect(result.current.errors.cost[0]).toMatchObject({ position: 6 });
  });

  it('reports a general rejection when the server refuses without a visible error', async () => {
    const { result, rerender } = await setup(
      categoryInput({ cost: 'quantity * price' }),
    );
    post.mockResolvedValueOnce(
      ok({ valid: false, coefficientKeys: [], errors: [] }),
    );

    let valid: boolean | undefined;
    await act(async () => {
      valid = await result.current.checkOnServer();
    });

    expect(valid).toBe(false);
    expect(result.current.serverRejected).toBe(true);

    rerender(categoryInput({ cost: 'quantity * price + 1' }));
    expect(result.current.serverRejected).toBe(false);
  });

  it('does not repeat an error that both the client and the server found', async () => {
    const { result } = await setup(categoryInput({ cost: 'quantity * prise' }));
    post.mockResolvedValueOnce(
      ok({
        valid: false,
        coefficientKeys: [],
        errors: [
          {
            formula: 'cost',
            code: 'UNKNOWN_VARIABLE',
            position: 11,
            length: 5,
            params: { name: 'prise' },
          },
          {
            formula: 'quantity',
            code: 'UNKNOWN_VARIABLE',
            position: 0,
            length: 4,
            params: { name: 'area' },
          },
        ],
      }),
    );

    await act(async () => {
      await result.current.checkOnServer();
    });

    expect(result.current.errors.cost).toHaveLength(1);
    expect(result.current.errors.quantity).toHaveLength(1);
  });

  it('confirms formulas that the server accepts', async () => {
    const { result } = await setup(categoryInput({}));
    post.mockResolvedValueOnce(
      ok({ valid: true, coefficientKeys: [], errors: [] }),
    );

    let valid: boolean | undefined;
    await act(async () => {
      valid = await result.current.checkOnServer();
    });

    expect(valid).toBe(true);
    expect(result.current.canSave).toBe(true);
  });

  it('blocks saving on division by zero in the preview', async () => {
    const { result, rerender } = await setup(
      categoryInput({ quantity: 'floorArea / (length - 4)' }),
    );

    expect(result.current.errors.quantity).toEqual([]);
    expect(result.current.previewProblem).toBe('DIVISION_BY_ZERO');
    expect(result.current.canSave).toBe(false);

    rerender(
      categoryInput(
        { quantity: 'floorArea / (length - 4)' },
        { ...DEFAULT_PREVIEW_SAMPLE, lengthM: 5 },
      ),
    );
    expect(result.current.previewProblem).toBeNull();
    expect(result.current.canSave).toBe(true);
  });

  it('blocks saving on a negative quantity in the preview', async () => {
    const { result } = await setup(
      categoryInput({ quantity: 'floorArea - 100' }),
    );

    expect(result.current.previewProblem).toBe('NEGATIVE');
    expect(result.current.canSave).toBe(false);
  });

  it.each(
    makeRulePreviewCases().map((item) => [item.body.level, item] as const),
  )(
    'matches the rules/preview response for %s',
    async (_level, { body, response }) => {
      const { result } = await setup({
        level: body.level,
        values: formulas({
          quantity: body.quantityFormula ?? '',
          cost: body.costFormula,
          labor: body.laborFormula ?? '',
        }),
        sample: DEFAULT_PREVIEW_SAMPLE,
      });

      expect(toRuleSample(DEFAULT_PREVIEW_SAMPLE)).toEqual(body.sample);
      expect(result.current.preview).toEqual(response);
      expect(result.current.canSave).toBe(true);
    },
  );
});
