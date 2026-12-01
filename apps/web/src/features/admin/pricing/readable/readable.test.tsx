import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { describeFormula, type ReadableNode } from './describe';
import { type ReadableCoefficient, ReadableFormula } from './ReadableFormula';

const LIVED_IN =
  "finishLevel == 'LIVED_IN' ? roomsFloorArea * (coef.prep_floor_demolition + coef.mat_demolition_disposal) + roomsWallArea * (coef.prep_wall_stripping + coef.mat_stripping_disposal) : 0";
const GLUE =
  'quantity * (price + (heatedFloor ? coef.tile_glue_heated : coef.tile_glue))';
const PLASTER =
  "roomsWallArea * (coef.prep_wall_plaster + coef.mat_wall_plaster) * (finishLevel == 'ROUGH' ? 1 : finishLevel == 'LIVED_IN' ? coef.lived_in_levelling_share : 0)";

const coefficient = (
  key: string,
  uk: string,
  en: string,
  value: number,
  unit?: string,
): ReadableCoefficient => ({
  id: `id-${key}`,
  key,
  name: { en, uk },
  value,
  unit: unit ? { en: unit, uk: unit } : undefined,
});

const coefficients = [
  coefficient(
    'prep_floor_demolition',
    'Демонтаж підлоги',
    'Floor demolition',
    3.5,
    '$/m²',
  ),
  coefficient(
    'mat_demolition_disposal',
    'Вивезення сміття',
    'Debris removal',
    0.8,
    '$/m²',
  ),
  coefficient(
    'prep_wall_stripping',
    'Зняття стін',
    'Wall stripping',
    2,
    '$/m²',
  ),
  coefficient(
    'mat_stripping_disposal',
    'Вивезення зі стін',
    'Stripping removal',
    0.5,
    '$/m²',
  ),
  coefficient(
    'tile_glue_heated',
    'Клей для теплої підлоги',
    'Heated floor glue',
    4,
  ),
  coefficient('tile_glue', 'Клей для плитки', 'Tile glue', 3),
  coefficient('prep_wall_plaster', 'Штукатурка', 'Plaster', 6, '$/m²'),
  coefficient(
    'mat_wall_plaster',
    'Матеріал штукатурки',
    'Plaster material',
    2,
    '$/m²',
  ),
  coefficient(
    'lived_in_levelling_share',
    'Частка вирівнювання',
    'Levelling share',
    0.3,
  ),
];

const kind = (node: ReadableNode | null) => node?.kind;

describe('describeFormula', () => {
  it('returns null when parsing fails', () => {
    expect(describeFormula('1 +')).toBeNull();
  });

  it('keeps parentheses only where precedence needs them', () => {
    const grouped = describeFormula('(price + waste) * quantity');
    expect(grouped).toMatchObject({
      kind: 'product',
      factors: [{ kind: 'group', node: { kind: 'sum' } }, { kind: 'variable' }],
    });
    const plain = describeFormula('price + waste * quantity');
    expect(plain).toMatchObject({
      kind: 'sum',
      parts: [{ node: { kind: 'variable' } }, { node: { kind: 'product' } }],
    });
    expect(describeFormula('price - (waste + quantity)')).toMatchObject({
      kind: 'sum',
      parts: [{}, { sign: '-', node: { kind: 'group' } }],
    });
    expect(describeFormula('price / (waste * quantity)')).toMatchObject({
      kind: 'division',
      right: { kind: 'group' },
    });
  });

  it('flattens nested conditionals into branches and an otherwise', () => {
    const node = describeFormula(PLASTER);
    expect(node).toMatchObject({ kind: 'product' });
    const condition = (node as Extract<ReadableNode, { kind: 'product' }>)
      .factors[2];
    expect(condition).toMatchObject({ kind: 'group' });
    const inner = (condition as Extract<ReadableNode, { kind: 'group' }>).node;
    expect(inner).toMatchObject({
      kind: 'condition',
      branches: [
        {
          test: { kind: 'comparison', right: { kind: 'enum', value: 'ROUGH' } },
        },
        {
          test: {
            kind: 'comparison',
            right: { kind: 'enum', value: 'LIVED_IN' },
          },
        },
      ],
      otherwise: { kind: 'number', value: 0 },
    });
  });

  it('keeps the explicit zero of a cond ? x : 0 formula', () => {
    expect(describeFormula(LIVED_IN)).toMatchObject({
      kind: 'condition',
      branches: [{ then: { kind: 'sum' } }],
      otherwise: { kind: 'number', value: 0 },
    });
  });

  it('describes logical operators, flags and negation', () => {
    expect(
      describeFormula('heatedFloor && !balconyTiles ? 1 : 0'),
    ).toMatchObject({
      kind: 'condition',
      branches: [
        {
          test: {
            kind: 'logical',
            operator: 'and',
            operands: [
              { kind: 'flag', name: 'heatedFloor', value: true },
              { kind: 'flag', name: 'balconyTiles', value: false },
            ],
          },
        },
      ],
    });
    expect(
      describeFormula('heatedFloor || balconyTiles ? 1 : 0'),
    ).toMatchObject({ branches: [{ test: { operator: 'or' } }] });
    expect(
      describeFormula('(heatedFloor || balconyTiles) && puttyRequired ? 1 : 0'),
    ).toMatchObject({
      branches: [
        { test: { operator: 'and', operands: [{ kind: 'group' }, {}] } },
      ],
    });
  });

  it('describes functions, unary minus and coefficients', () => {
    expect(describeFormula('max(price, -waste)')).toMatchObject({
      kind: 'call',
      name: 'max',
      args: [{ kind: 'variable' }, { kind: 'negate' }],
    });
    expect(kind(describeFormula('coef.tile_glue'))).toBe('coefficient');
    expect(describeFormula('-(price + 1)')).toMatchObject({
      kind: 'negate',
      node: { kind: 'group' },
    });
  });
});

describe.each(forEachLocale)('ReadableFormula (%s)', (locale) => {
  const text = (container: HTMLElement) => {
    const clone = container.cloneNode(true) as HTMLElement;
    for (const tip of clone.querySelectorAll('[role="tooltip"]')) tip.remove();
    return clone.textContent?.replace(/\s+/g, ' ').trim();
  };

  it('links coefficients to their pages with value and unit', async () => {
    const { container } = renderWithProviders(
      <ReadableFormula source={LIVED_IN} coefficients={coefficients} />,
      { locale },
    );
    const link = within(container).getByRole('link', {
      name: locale === 'uk' ? 'Демонтаж підлоги' : 'Floor demolition',
    });
    expect(link.getAttribute('href')).toContain(
      '/admin/pricing/coefficients/id-prep_floor_demolition',
    );
    expect(within(container).getAllByRole('link')).toHaveLength(4);
    expect(text(container)).toContain(
      locale === 'uk' ? '3,5 $/m²' : '3.5 $/m²',
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders a condition as a list of branches with otherwise', async () => {
    const { container } = renderWithProviders(
      <ReadableFormula source={PLASTER} coefficients={coefficients} />,
      { locale },
    );
    const content = text(container) ?? '';
    if (locale === 'uk') {
      expect(content).toContain('Якщо рівень оздоблення — Чорнова: 1');
      expect(content).toContain(
        'якщо рівень оздоблення — Житлова (з ремонтом):',
      );
      expect(content).toContain('інакше: 0');
    } else {
      expect(content).toContain('If finish level is Rough');
      expect(content).toContain('otherwise: 0');
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders flags and operators', async () => {
    const { container } = renderWithProviders(
      <ReadableFormula source={GLUE} coefficients={coefficients} />,
      { locale },
    );
    const content = text(container) ?? '';
    expect(content).toContain(
      locale === 'uk' ? 'тепла підлога — так' : 'heated floor: yes',
    );
    expect(content).toContain('×');
    expect(content).toContain('+');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('marks unknown coefficients and unreadable formulas', () => {
    const unknown = renderWithProviders(
      <ReadableFormula source="coef.missing_one * 2" coefficients={[]} />,
      { locale },
    );
    expect(text(unknown.container)).toContain('missing_one');
    unknown.unmount();
    const broken = renderWithProviders(
      <ReadableFormula source="1 +" coefficients={[]} />,
      { locale },
    );
    expect(broken.container.querySelector('p')).not.toBeNull();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
