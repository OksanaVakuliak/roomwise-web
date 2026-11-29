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
    (event: React.ChangeEvent<HTMLInputElement>) =>
      setValues((current) => ({
        ...current,
        [event.target.name]: event.target.value,
      })),
    [],
  );
  return (
    <>
      {(['quantity', 'cost', 'labor'] as const).map((kind) => (
        <input
          key={kind}
          name={kind}
          aria-label={kind}
          value={values[kind]}
          onChange={onChange}
        />
      ))}
      <output data-testid="coefficients">{check.coefficientsStatus}</output>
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
  await waitFor(
    () => expect(screen.getByTestId('coefficients')).toHaveTextContent('ready'),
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

describe.each(forEachLocale)('RulePreview (%s)', (locale) => {
  const t = texts(locale).preview;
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

  it('exercises an enum variable through a select with human labels', async () => {
    await renderHarness(locale, 'OBJECT', {
      cost: "finishLevel == 'LIVED_IN' ? roomsFloorArea * 10 : 0",
    });
    const finish = screen.getByLabelText(texts(locale).vars.finishLevel.label);
    const labels = locale === 'uk' ? 'Чорнова' : 'Rough';

    expect(finish).toHaveValue('ROUGH');
    expect(within(finish).getByText(labels)).toBeInTheDocument();
    await waitFor(() =>
      expect(resultOf(t.amount).getByText(/^\D*0\D*$/)).toBeInTheDocument(),
    );

    fireEvent.change(finish, { target: { value: 'LIVED_IN' } });

    await waitFor(() =>
      expect(resultOf(t.amount).getByText(/140/)).toBeInTheDocument(),
    );
    expect(
      JSON.parse(
        window.sessionStorage.getItem(PREVIEW_SAMPLE_STORAGE_KEY) ?? '{}',
      ),
    ).toMatchObject({ finishLevel: 'LIVED_IN' });
  });

  it('shows enum and boolean values in the used values with labels', async () => {
    await renderHarness(locale, 'OBJECT', {
      cost: "balconyTiles && finishLevel == 'ROUGH' ? 100 : 0",
    });
    const values = screen.getByRole('heading', { name: t.values })
      .parentElement as HTMLElement;
    const yes = locale === 'uk' ? 'Так' : 'Yes';
    const no = locale === 'uk' ? 'Ні' : 'No';

    await waitFor(() =>
      expect(within(values).getByText(no)).toBeInTheDocument(),
    );
    expect(
      within(values).getByText(locale === 'uk' ? 'Чорнова' : 'Rough'),
    ).toBeInTheDocument();
    expect(within(values).queryByText('ROUGH')).toBeNull();

    fireEvent.click(
      screen.getByLabelText(texts(locale).vars.balconyTiles.label),
    );

    await waitFor(() =>
      expect(within(values).getByText(yes)).toBeInTheDocument(),
    );
    expect(resultOf(t.amount).getByText(/100/)).toBeInTheDocument();
  });

  it('shows the room and product controls only for the levels that have them', async () => {
    const vars = texts(locale).vars;
    await renderHarness(locale, 'OBJECT', { cost: 'roomsWallArea' });
    expect(screen.queryByLabelText(vars.roomType.label)).toBeNull();
    expect(screen.queryByLabelText(vars.unit.label)).toBeNull();
    expect(screen.queryByLabelText(vars.heatedFloor.label)).toBeNull();
    expect(screen.getByLabelText(vars.scope.label)).toBeInTheDocument();
  });

  it('shows the room, product and object controls for category rules', async () => {
    const vars = texts(locale).vars;
    await renderHarness(locale);
    expect(screen.getByLabelText(vars.roomType.label)).toBeInTheDocument();
    expect(screen.getByLabelText(vars.unit.label)).toBeInTheDocument();
    expect(screen.getByLabelText(vars.heatedFloor.label)).toBeInTheDocument();
    expect(screen.getByLabelText(vars.finishLevel.label)).toBeInTheDocument();
  });

  it('falls back to the defaults for stored enum and boolean values that are not valid', async () => {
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
        finishLevel: 'GOLD_PLATED',
        scope: 'PARTIAL',
        balconyTiles: 'yes',
      }),
    );

    await renderHarness(locale, 'OBJECT', { cost: 'roomsWallArea' });

    await waitFor(() => expect(screen.getByLabelText(t.length)).toHaveValue(6));
    expect(
      screen.getByLabelText(texts(locale).vars.finishLevel.label),
    ).toHaveValue('ROUGH');
    expect(screen.getByLabelText(texts(locale).vars.scope.label)).toHaveValue(
      'PARTIAL',
    );
    expect(
      screen.getByLabelText(texts(locale).vars.balconyTiles.label),
    ).not.toBeChecked();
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
  });
});
