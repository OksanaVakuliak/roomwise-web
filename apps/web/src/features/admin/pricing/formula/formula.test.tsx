import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { useCallback, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminCoefficients } from '@/test/fixtures/admin/coefficients';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import {
  EMPTY_FORMULAS,
  FormulaEditor,
  type FormulaValues,
  PREVIEW_SAMPLE_STORAGE_KEY,
  RulePreview,
  useFormulaCheck,
  usePreviewSample,
} from './index';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const coefficientsUrl = '/api/v1/admin/pricing/coefficients';

const texts = (locale: Locale) => catalogs[locale as 'en' | 'uk'].AdminFormula;

function Harness({
  level,
  initial,
}: {
  level: 'OBJECT' | 'CATEGORY' | 'MATERIAL_TYPE' | 'SURFACE';
  initial: Partial<FormulaValues>;
}) {
  const [values, setValues] = useState({ ...EMPTY_FORMULAS, ...initial });
  const { sample, update, reset } = usePreviewSample();
  const check = useFormulaCheck({ level, values, sample });
  const onChange = useCallback(
    (kind: keyof FormulaValues, value: string) =>
      setValues((current) => ({ ...current, [kind]: value })),
    [],
  );
  return (
    <>
      <FormulaEditor
        level={level}
        values={values}
        check={check}
        onChange={onChange}
      />
      <RulePreview
        level={level}
        check={check}
        sample={sample}
        onSampleChange={update}
        onReset={reset}
      />
      <output data-testid="can-save">{String(check.canSave)}</output>
    </>
  );
}

async function renderHarness(
  locale: Locale,
  level: 'OBJECT' | 'CATEGORY' | 'MATERIAL_TYPE' | 'SURFACE' = 'CATEGORY',
  initial: Partial<FormulaValues> = {
    quantity: 'floorArea',
    cost: 'quantity * price',
  },
) {
  const view = renderWithProviders(
    <Harness level={level} initial={initial} />,
    {
      locale,
    },
  );
  await screen.findByRole(
    'button',
    { name: /coef\.labor_per_sqm/ },
    { timeout: 5000 },
  );
  return view;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
  get.mockImplementation((path: string) =>
    path === coefficientsUrl
      ? Promise.resolve({
          data: makeAdminCoefficients(),
          response: { status: 200 },
        })
      : Promise.reject(new Error(`unexpected GET ${path}`)),
  );
});

describe.each(forEachLocale)('FormulaEditor (%s)', (locale) => {
  const t = texts(locale);
  const field = (label: string) => screen.getByLabelText(label);
  const paletteButton = (token: string) =>
    screen.getByText(token).closest('button') as HTMLButtonElement;

  it('shows quantity, cost and labor fields for category rules, axe clean', async () => {
    const { container } = await renderHarness(locale);

    expect(field(t.editor.quantity)).toHaveValue('floorArea');
    expect(field(t.editor.cost)).toHaveValue('quantity * price');
    expect(field(t.editor.labor)).toHaveValue('');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows only the cost field for object rules', async () => {
    await renderHarness(locale, 'OBJECT', { cost: 'totalArea * 2' });

    expect(field(t.editor.cost)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.editor.quantity)).toBeNull();
    expect(screen.queryByLabelText(t.editor.labor)).toBeNull();
  });

  it('groups the palette into variables, coefficients and functions', async () => {
    await renderHarness(locale);

    for (const title of [
      t.editor.groupVariables,
      t.editor.groupCoefficients,
      t.editor.groupFunctions,
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(paletteButton('floorArea')).toHaveTextContent(
      t.vars.floorArea.label,
    );
    expect(paletteButton('coef.putty_layers')).toBeInTheDocument();
    expect(paletteButton('min()')).toHaveTextContent(t.functions.min.label);
  });

  it('inserts a palette item into the last focused field', async () => {
    await renderHarness(locale);

    fireEvent.focus(field(t.editor.labor));
    fireEvent.click(paletteButton('coef.labor_per_sqm'));
    expect(field(t.editor.labor)).toHaveValue('coef.labor_per_sqm');
    expect(field(t.editor.cost)).toHaveValue('quantity * price');

    fireEvent.focus(field(t.editor.quantity));
    fireEvent.click(paletteButton('width'));
    expect(field(t.editor.quantity)).toHaveValue('floorAreawidth');
    expect(field(t.editor.labor)).toHaveValue('coef.labor_per_sqm');
  });

  it('inserts into the cost field when no field was focused', async () => {
    await renderHarness(locale);

    fireEvent.click(paletteButton('quantity'));
    expect(field(t.editor.cost)).toHaveValue('quantity * pricequantity');
    expect(field(t.editor.quantity)).toHaveValue('floorArea');
  });

  it('puts the caret between the parentheses of an inserted function', async () => {
    await renderHarness(locale);

    const cost = field(t.editor.cost) as HTMLInputElement;
    fireEvent.focus(cost);
    cost.setSelectionRange(cost.value.length, cost.value.length);
    fireEvent.click(paletteButton('min()'));
    expect(cost).toHaveValue('quantity * pricemin()');
    expect(cost.selectionStart).toBe('quantity * pricemin('.length);
  });

  it('shows a localized error with the nearest name and blocks saving', async () => {
    const { container } = await renderHarness(locale, 'CATEGORY', {
      quantity: 'floorArea',
      cost: 'quantity * prise',
    });

    const message =
      locale === 'en'
        ? 'Unknown name “prise”. Did you mean “price”?'
        : 'Невідоме ім’я «prise». Можливо, ви мали на увазі «price»?';
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(field(t.editor.cost)).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByRole('button', { name: t.editor.goToError }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('can-save')).toHaveTextContent('false');
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.change(field(t.editor.cost), {
      target: { value: 'quantity * price' },
    });
    expect(screen.queryByText(message)).toBeNull();
    expect(screen.getByTestId('can-save')).toHaveTextContent('true');
  });
});

describe.each(forEachLocale)('RulePreview (%s)', (locale) => {
  const t = texts(locale).preview;
  const tEditor = texts(locale).editor;
  const resultOf = (label: string) => {
    const block = screen.getByRole('heading', { name: t.result })
      .parentElement as HTMLElement;
    return within(within(block).getByText(label).closest('div') as HTMLElement);
  };

  it('previews the default 4 x 3.5 x 2.7 m room, axe clean', async () => {
    const { container } = await renderHarness(locale);

    expect(screen.getByLabelText(t.length)).toHaveValue(4);
    expect(screen.getByLabelText(t.width)).toHaveValue(3.5);
    expect(screen.getByLabelText(t.height)).toHaveValue(2.7);
    expect(resultOf(t.quantity).getByText(/14/)).toBeInTheDocument();
    expect(resultOf(t.amount).getByText(/350/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('recalculates when the sample changes and keeps it in sessionStorage', async () => {
    await renderHarness(locale);

    fireEvent.change(screen.getByLabelText(t.length), {
      target: { value: '5' },
    });

    await waitFor(() =>
      expect(resultOf(t.quantity).getByText(/17/)).toBeInTheDocument(),
    );
    expect(
      JSON.parse(
        window.sessionStorage.getItem(PREVIEW_SAMPLE_STORAGE_KEY) ?? '{}',
      ),
    ).toMatchObject({ lengthM: 5, widthM: 3.5, heightM: 2.7 });

    fireEvent.click(screen.getByRole('button', { name: t.reset }));
    expect(screen.getByLabelText(t.length)).toHaveValue(4);
  });

  it('restores the sample stored in sessionStorage', async () => {
    window.sessionStorage.setItem(
      PREVIEW_SAMPLE_STORAGE_KEY,
      JSON.stringify({
        lengthM: 6,
        widthM: 2,
        heightM: 2.5,
        priceUsd: 10,
        wastePercent: 5,
        surfaceArea: 12,
        totalAreaSqm: 12,
      }),
    );

    await renderHarness(locale);

    await waitFor(() => expect(screen.getByLabelText(t.length)).toHaveValue(6));
  });

  it('keeps the previous sample when a field is cleared or set negative', async () => {
    await renderHarness(locale);
    const length = screen.getByLabelText(t.length);
    const stored = () =>
      JSON.parse(
        window.sessionStorage.getItem(PREVIEW_SAMPLE_STORAGE_KEY) ?? '{}',
      );

    fireEvent.change(length, { target: { value: '' } });
    expect(length).toHaveValue(null);
    expect(stored().lengthM).toBe(4);
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.change(length, { target: { value: '-3' } });
    expect(stored().lengthM).toBe(4);

    fireEvent.change(length, { target: { value: '6' } });
    await waitFor(() => expect(stored().lengthM).toBe(6));
    fireEvent.blur(length);
    expect(length).toHaveValue(6);
  });

  it('falls back to the defaults when the stored sample has a negative value', async () => {
    window.sessionStorage.setItem(
      PREVIEW_SAMPLE_STORAGE_KEY,
      JSON.stringify({
        lengthM: -6,
        widthM: 2,
        heightM: 2.5,
        priceUsd: 10,
        wastePercent: 5,
        surfaceArea: 12,
        totalAreaSqm: 12,
      }),
    );

    await renderHarness(locale);

    expect(screen.getByLabelText(t.length)).toHaveValue(4);
    expect(screen.getByLabelText(t.width)).toHaveValue(3.5);
  });

  it('shows the product sample only where the level has a product', async () => {
    await renderHarness(locale, 'SURFACE', { cost: 'surfaceArea * 2' });

    expect(screen.getByLabelText(t.surfaceArea)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.price)).toBeNull();
  });

  it('shows the room size fields for object rules', async () => {
    await renderHarness(locale, 'OBJECT', { cost: 'roomsWallArea * 2' });

    expect(screen.getByLabelText(t.length)).toBeInTheDocument();
    expect(screen.getByLabelText(t.width)).toBeInTheDocument();
    expect(screen.getByLabelText(t.height)).toBeInTheDocument();
    expect(screen.getByLabelText(t.totalArea)).toBeInTheDocument();
    expect(screen.queryByLabelText(t.price)).toBeNull();
    expect(screen.queryByLabelText(t.surfaceArea)).toBeNull();
  });

  it('reports division by zero and says that saving is blocked', async () => {
    const { container } = await renderHarness(locale, 'CATEGORY', {
      quantity: 'floorArea / (length - 4)',
      cost: 'quantity * price',
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(t.divisionByZero);
    expect(alert).toHaveTextContent(t.blocked);
    expect(screen.getByTestId('can-save')).toHaveTextContent('false');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('reports a negative quantity', async () => {
    await renderHarness(locale, 'CATEGORY', {
      quantity: 'floorArea - 100',
      cost: 'quantity * price',
    });

    expect(screen.getByRole('alert')).toHaveTextContent(t.negative);
    expect(screen.getByTestId('can-save')).toHaveTextContent('false');
  });

  it('asks to fill in the formulas when there is nothing to preview', async () => {
    await renderHarness(locale, 'CATEGORY', {});

    expect(screen.getByText(t.incomplete)).toBeInTheDocument();
    expect(screen.queryByText(tEditor.coefficientsFailed)).toBeNull();
  });
});
