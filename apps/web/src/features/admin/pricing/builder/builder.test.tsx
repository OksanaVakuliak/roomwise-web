import type { RuleLevel } from '@roomwise/calc-engine';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Locale } from 'next-intl';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useFormulaCheck,
  usePreviewSample,
} from '@/features/admin/pricing/formula';
import {
  buildFormulas,
  type RuleTemplate,
  validateTemplate,
} from '@/features/admin/pricing/templates';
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
import { defaultTemplate, RuleBuilder } from './index';

vi.mock('@/lib/api/client', () => ({
  api: { GET: vi.fn(), POST: vi.fn() },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const catalogs = { en, uk };
const coefficientsUrl = '/api/v1/admin/pricing/coefficients';

function Harness({
  level,
  initial,
}: {
  level: RuleLevel;
  initial?: RuleTemplate;
}) {
  const [template, setTemplate] = useState(initial ?? defaultTemplate(level));
  const { sample } = usePreviewSample();
  const formulas = buildFormulas(level, template);
  const check = useFormulaCheck({
    level,
    values: {
      quantity: formulas.quantityFormula ?? '',
      cost: formulas.costFormula,
      labor: formulas.laborFormula ?? '',
    },
    sample,
  });
  const ready = check.coefficientsStatus === 'ready';
  const problems = ready
    ? validateTemplate(
        level,
        template,
        check.coefficients.map((coefficient) => coefficient.key),
      )
    : [];
  return (
    <>
      <RuleBuilder
        level={level}
        template={template}
        problems={problems}
        check={check}
        onChange={setTemplate}
      />
      <output data-testid="quantity">{formulas.quantityFormula}</output>
      <output data-testid="cost">{formulas.costFormula}</output>
      <output data-testid="labor">{formulas.laborFormula}</output>
      <output data-testid="problems">{problems.length}</output>
      <output data-testid="status">{check.coefficientsStatus}</output>
    </>
  );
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

describe.each(forEachLocale)('RuleBuilder (%s)', (locale) => {
  const lang = locale as Locale as 'en' | 'uk';
  const c = catalogs[lang].AdminRules.builder;
  const vars = catalogs[lang].AdminFormula.vars;
  const coefficient = (key: string) =>
    makeAdminCoefficients().items.find((item) => item.key === key)?.name[
      lang
    ] as string;

  const renderBuilder = async (level: RuleLevel, initial?: RuleTemplate) => {
    const view = renderWithProviders(
      <Harness level={level} initial={initial} />,
      { locale },
    );
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('ready'),
    );
    return view;
  };
  const out = (id: string) => screen.getByTestId(id).textContent;
  const pick = (label: string, value: string, at = 0) =>
    fireEvent.change(screen.getAllByLabelText(label)[at], {
      target: { value },
    });

  describe('material template', () => {
    it('generates the formulas for the default template', async () => {
      await renderBuilder('CATEGORY');

      expect(out('quantity')).toBe('floorArea * (1 + waste)');
      expect(out('cost')).toBe('quantity * price');
      expect(out('labor')).toBe('');
    });

    it('lists the allowed measures with human labels and a piece', async () => {
      await renderBuilder('CATEGORY');
      const select = screen.getByLabelText(c.material.measure);

      expect(
        within(select).getByRole('option', { name: vars.wallArea.label }),
      ).toBeInTheDocument();
      expect(
        within(select).getByRole('option', { name: c.material.piece }),
      ).toBeInTheDocument();
      expect(
        within(select).queryByRole('option', { name: vars.price.label }),
      ).toBeNull();

      pick(c.material.measure, 'wallArea');
      expect(out('quantity')).toBe('wallArea * (1 + waste)');
    });

    it('turns the waste allowance off and on', async () => {
      await renderBuilder('CATEGORY');

      fireEvent.click(screen.getByLabelText(c.material.waste));
      expect(out('quantity')).toBe('floorArea');
      fireEvent.click(screen.getByLabelText(c.material.waste));
      expect(out('quantity')).toBe('floorArea * (1 + waste)');
    });

    it('counts pieces without a waste allowance', async () => {
      await renderBuilder('CATEGORY');

      pick(c.material.measure, 'piece');
      const waste = screen.getByLabelText(c.material.waste);
      expect(waste).toBeDisabled();
      expect(waste).not.toBeChecked();
      expect(out('quantity')).toBe('1');
      expect(out('problems')).toBe('0');

      fireEvent.click(screen.getByLabelText(c.material.laborEnabled));
      pick(c.material.laborRate, 'labor_per_sqm');
      expect(out('labor')).toBe('quantity * coef.labor_per_sqm');
      expect(screen.getByText(c.material.laborHintPiece)).toBeInTheDocument();
    });

    it('adds and removes coefficient surcharges', async () => {
      await renderBuilder('CATEGORY');
      expect(screen.getByText(c.material.noAddons)).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: c.material.addAddon }),
      );
      expect(out('problems')).toBe('1');
      expect(screen.getByText(c.problems.EMPTY_KEY)).toBeInTheDocument();
      pick(c.material.addonCoefficient, 'heated_floor_per_sqm', 0);
      expect(out('cost')).toBe(
        'quantity * (price + coef.heated_floor_per_sqm)',
      );
      expect(out('problems')).toBe('0');

      fireEvent.click(
        screen.getByRole('button', { name: c.material.addAddon }),
      );
      pick(c.material.addonCoefficient, 'putty_layers', 1);
      expect(out('cost')).toBe(
        'quantity * (price + coef.heated_floor_per_sqm + coef.putty_layers)',
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: c.material.removeAddon.replace('{n}', '1'),
        }),
      );
      expect(out('cost')).toBe('quantity * (price + coef.putty_layers)');
      fireEvent.click(
        screen.getByRole('button', {
          name: c.material.removeAddon.replace('{n}', '1'),
        }),
      );
      expect(out('cost')).toBe('quantity * price');
    });

    it('builds a surcharge that depends on a condition', async () => {
      await renderBuilder('CATEGORY');

      fireEvent.click(
        screen.getByRole('button', { name: c.material.addAddon }),
      );
      pick(c.material.addonKind, 'flag');
      const flag = screen.getByLabelText(c.material.addonFlag);
      expect(
        within(flag).getByRole('option', { name: vars.heatedFloor.label }),
      ).toBeInTheDocument();
      pick(c.material.addonWhenTrue, 'heated_floor_per_sqm');
      pick(c.material.addonWhenFalse, 'putty_layers');

      expect(out('cost')).toBe(
        'quantity * (price + (heatedFloor ? coef.heated_floor_per_sqm : coef.putty_layers))',
      );
      expect(out('problems')).toBe('0');
    });

    it('shows the coefficient value and unit and groups them', async () => {
      await renderBuilder('CATEGORY');
      fireEvent.click(screen.getByLabelText(c.material.laborEnabled));
      const select = screen.getByLabelText(c.material.laborRate);

      const option = within(select).getByRole('option', {
        name: new RegExp(`^${coefficient('labor_per_sqm')} \\(`),
      });
      expect(option.textContent).toContain(lang === 'uk' ? '12,5' : '12.5');
      expect(option.textContent).toContain(
        lang === 'uk' ? 'USD/м²' : 'USD/sqm',
      );
      expect(select.querySelectorAll('optgroup').length).toBeGreaterThan(1);
      expect(
        screen.getAllByRole('link', { name: c.coefficient.new })[0],
      ).toHaveAttribute(
        'href',
        expect.stringContaining('/admin/pricing/coefficients/new'),
      );
    });

    it('shows the generated formulas in plain words', async () => {
      await renderBuilder('CATEGORY');
      fireEvent.click(screen.getByLabelText(c.material.laborEnabled));
      pick(c.material.laborRate, 'labor_per_sqm');

      const summary = screen
        .getByText(c.summary.title)
        .closest('section') as HTMLElement;
      expect(
        within(summary)
          .getAllByRole('term')
          .map((term) => term.textContent),
      ).toEqual([c.summary.quantity, c.summary.cost, c.summary.labor]);
      expect(
        within(summary).getByRole('link', {
          name: coefficient('labor_per_sqm'),
        }),
      ).toBeInTheDocument();
    });

    it('is axe clean', async () => {
      const { container } = await renderBuilder('MATERIAL_TYPE', {
        kind: 'material',
        measure: 'floorArea',
        waste: true,
        addons: [
          { kind: 'coef', key: 'putty_layers' },
          {
            kind: 'flag',
            flag: 'heatedFloor',
            whenTrue: 'heated_floor_per_sqm',
            whenFalse: 'putty_layers',
          },
        ],
        labor: 'labor_per_sqm',
      });
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  describe('composite template', () => {
    it('generates the cost from the default term', async () => {
      await renderBuilder('SURFACE');
      expect(out('cost')).toBe('0');
      expect(out('problems')).toBe('1');

      pick(c.composite.addCoefficient, 'putty_layers');
      expect(out('cost')).toBe('surfaceArea * coef.putty_layers');
      expect(out('problems')).toBe('0');
    });

    it('sums several coefficients and removes them as chips', async () => {
      await renderBuilder('SURFACE');
      pick(c.composite.addCoefficient, 'putty_layers');
      pick(c.composite.addCoefficient, 'labor_per_sqm');
      expect(out('cost')).toBe(
        'surfaceArea * (coef.putty_layers + coef.labor_per_sqm)',
      );
      const picker = screen.getByLabelText(c.composite.addCoefficient);
      expect(
        within(picker).queryByRole('option', {
          name: new RegExp(`^${coefficient('putty_layers')} \\(`),
        }),
      ).toBeNull();

      fireEvent.click(
        screen.getByRole('button', {
          name: c.composite.removeCoefficient.replace(
            '{name}',
            coefficient('putty_layers'),
          ),
        }),
      );
      expect(out('cost')).toBe('surfaceArea * coef.labor_per_sqm');
    });

    it('multiplies by an optional share', async () => {
      await renderBuilder('SURFACE');
      pick(c.composite.addCoefficient, 'putty_layers');

      pick(c.composite.factor, 'labor_per_sqm');
      expect(out('cost')).toBe(
        'surfaceArea * coef.putty_layers * coef.labor_per_sqm',
      );
      pick(c.composite.factor, '');
      expect(out('cost')).toBe('surfaceArea * coef.putty_layers');
      expect(
        within(screen.getByLabelText(c.composite.factor)).getByRole('option', {
          name: c.composite.noFactor,
        }),
      ).toBeInTheDocument();
    });

    it('limits a term to finish levels and blocks an empty choice', async () => {
      await renderBuilder('OBJECT');
      pick(c.composite.addCoefficient, 'putty_layers');
      const rough = catalogs[lang].ObjectStep.form.finishRough;
      const pre = catalogs[lang].ObjectStep.form.finishPre;
      const livedIn = catalogs[lang].ObjectStep.form.finishLivedIn;

      fireEvent.click(screen.getByLabelText(pre));
      fireEvent.click(screen.getByLabelText(livedIn));
      expect(out('cost')).toBe(
        "(finishLevel == 'ROUGH' ? roomsFloorArea * coef.putty_layers : 0)",
      );

      fireEvent.click(screen.getByLabelText(rough));
      expect(out('problems')).toBe('1');
      const measure = vars.roomsFloorArea.label;
      expect(
        screen.getByText(
          c.problems.EMPTY_FINISH_LEVELS.replace('{subject}', measure),
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(c.summary.title)).toBeNull();
    });

    it('applies a term only when a condition holds', async () => {
      await renderBuilder('OBJECT');
      pick(c.composite.addCoefficient, 'putty_layers');

      const select = screen.getByLabelText(c.composite.flag);
      expect(
        within(select).getByRole('option', { name: c.composite.always }),
      ).toBeInTheDocument();
      pick(c.composite.flag, 'balconyTiles');
      expect(out('cost')).toBe(
        '(balconyTiles ? roomsFloorArea * coef.putty_layers : 0)',
      );
      pick(c.composite.flag, '');
      expect(out('cost')).toBe('roomsFloorArea * coef.putty_layers');
    });

    it('adds and removes terms', async () => {
      await renderBuilder('OBJECT');
      pick(c.composite.addCoefficient, 'putty_layers');

      fireEvent.click(
        screen.getByRole('button', { name: c.composite.addTerm }),
      );
      expect(
        screen.getByRole('group', {
          name: c.composite.term.replace('{n}', '2'),
        }),
      ).toBeInTheDocument();
      pick(c.composite.measure, 'balconyArea', 1);
      pick(c.composite.addCoefficient, 'labor_per_sqm', 1);
      expect(out('cost')).toBe(
        'roomsFloorArea * coef.putty_layers + balconyArea * coef.labor_per_sqm',
      );

      fireEvent.click(
        screen.getByRole('button', {
          name: c.composite.removeTerm.replace('{n}', '1'),
        }),
      );
      expect(out('cost')).toBe('balconyArea * coef.labor_per_sqm');
      fireEvent.click(
        screen.getByRole('button', {
          name: c.composite.removeTerm.replace('{n}', '1'),
        }),
      );
      expect(screen.getByText(c.composite.empty)).toBeInTheDocument();
      expect(out('cost')).toBe('0');
    });

    it('is axe clean', async () => {
      const { container } = await renderBuilder('OBJECT', {
        kind: 'composite',
        terms: [
          {
            measure: 'totalArea',
            coefficients: ['putty_layers', 'labor_per_sqm'],
            factor: 'heated_floor_per_sqm',
            finishLevels: ['ROUGH'],
            flag: 'balconyTiles',
          },
        ],
      });
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  it('waits for the coefficients before showing the summary', async () => {
    get.mockImplementation(() => new Promise(() => {}));
    renderWithProviders(<Harness level="CATEGORY" />, { locale });

    expect(screen.queryByText(c.summary.title)).toBeNull();
    await waitFor(() =>
      expect(screen.getByLabelText(c.material.measure)).toBeInTheDocument(),
    );
  });
});
