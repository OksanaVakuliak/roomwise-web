import type { RuleLevel } from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import { buildFormulas, validateTemplate } from './build';
import { recognizeTemplate } from './recognize';
import { SEED_RULES } from './seed-formulas';
import type {
  CompositeTemplate,
  FinishLevel,
  MaterialTemplate,
  RuleTemplate,
  Term,
} from './types';

const ALL: FinishLevel[] = ['ROUGH', 'PRE_FINISH', 'LIVED_IN'];

function term(
  partial: Partial<Term> & Pick<Term, 'measure' | 'coefficients'>,
): Term {
  return { factor: null, finishLevels: ALL, flag: null, ...partial };
}

function seed(name: string) {
  const rule = SEED_RULES.find((entry) => entry.name === name);
  if (!rule) {
    throw new Error(name);
  }
  return rule;
}

function recognizeSeed(name: string): RuleTemplate | null {
  const rule = seed(name);
  return recognizeTemplate(rule.level, rule);
}

function formulas(costFormula: string, quantityFormula: string | null = null) {
  return { quantityFormula, costFormula, laborFormula: null };
}

describe('seed formulas', () => {
  it.each(SEED_RULES.map((rule) => [rule.name, rule] as const))(
    'recognizes %s and is stable',
    (_name, rule) => {
      const template = recognizeTemplate(rule.level, rule);
      expect(template).not.toBeNull();
      if (!template) {
        return;
      }
      const rebuilt = buildFormulas(rule.level, template);
      expect(recognizeTemplate(rule.level, rebuilt)).toEqual(template);
      expect(
        validateTemplate(rule.level, template, collectKeys(template)),
      ).toEqual([]);
    },
  );

  it('recognizes covering demolition', () => {
    expect(recognizeSeed('Covering demolition')).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'roomsFloorArea',
          coefficients: ['prep_floor_demolition', 'mat_demolition_disposal'],
          finishLevels: ['LIVED_IN'],
        }),
        term({
          measure: 'roomsWallArea',
          coefficients: ['prep_wall_stripping', 'mat_stripping_disposal'],
          finishLevels: ['LIVED_IN'],
        }),
      ],
    });
  });

  it('recognizes wall plastering with a factor', () => {
    expect(recognizeSeed('Wall plastering')).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'roomsWallArea',
          coefficients: ['prep_wall_plaster', 'mat_wall_plaster'],
          finishLevels: ['ROUGH'],
        }),
        term({
          measure: 'roomsWallArea',
          coefficients: ['prep_wall_plaster', 'mat_wall_plaster'],
          factor: 'lived_in_levelling_share',
          finishLevels: ['LIVED_IN'],
        }),
      ],
    });
  });

  it('recognizes the flagged balcony term', () => {
    expect(recognizeSeed('Balcony tile')).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'balconyArea',
          coefficients: ['balcony_tile', 'labor_balcony_tile'],
          flag: 'balconyTiles',
        }),
      ],
    });
  });

  it('recognizes ceiling preparation split by finish level', () => {
    expect(recognizeSeed('Ceiling preparation')).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'surfaceArea',
          coefficients: ['prep_ceiling_plaster', 'mat_ceiling_plaster'],
          finishLevels: ['ROUGH'],
        }),
        term({
          measure: 'surfaceArea',
          coefficients: ['prep_ceiling_putty', 'mat_putty'],
        }),
        term({
          measure: 'surfaceArea',
          coefficients: ['prep_ceiling_stripping', 'mat_stripping_disposal'],
          finishLevels: ['LIVED_IN'],
        }),
      ],
    });
  });

  it('recognizes the wiring rule excluding one level', () => {
    expect(recognizeSeed('Wiring')).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'roomsFloorArea',
          coefficients: ['eng_electrics_sqm', 'mat_electrics_sqm'],
          finishLevels: ['ROUGH', 'LIVED_IN'],
        }),
      ],
    });
  });

  it('recognizes the floor tile material type with a flag addon', () => {
    expect(recognizeSeed('Ceramic floor tile with glue')).toEqual({
      kind: 'material',
      measure: 'floorArea',
      waste: true,
      addons: [
        {
          kind: 'flag',
          flag: 'heatedFloor',
          whenTrue: 'tile_glue_heated',
          whenFalse: 'tile_glue',
        },
      ],
      labor: 'labor_floor_tile',
    });
  });

  it('recognizes a plain coefficient addon', () => {
    expect(recognizeSeed('Laminate with underlay')).toEqual({
      kind: 'material',
      measure: 'floorArea',
      waste: true,
      addons: [{ kind: 'coef', key: 'laminate_underlay' }],
      labor: 'labor_laminate',
    });
  });

  it('recognizes doors as pieces', () => {
    expect(recognizeSeed('Doors')).toEqual({
      kind: 'material',
      measure: 'piece',
      waste: false,
      addons: [],
      labor: 'labor_door',
    });
  });
});

function collectKeys(template: RuleTemplate): string[] {
  if (template.kind === 'composite') {
    return template.terms.flatMap((entry) => [
      ...entry.coefficients,
      ...(entry.factor ? [entry.factor] : []),
    ]);
  }
  return [
    ...(template.labor ? [template.labor] : []),
    ...template.addons.flatMap((addon) =>
      addon.kind === 'coef' ? [addon.key] : [addon.whenTrue, addon.whenFalse],
    ),
  ];
}

describe('recognition of equivalent text', () => {
  it('ignores ordering, nesting and redundant arithmetic', () => {
    const template = recognizeTemplate(
      'OBJECT',
      formulas(
        "(finishLevel == 'LIVED_IN' || finishLevel == 'ROUGH' ? (coef.b + coef.a) * roomsWallArea * 1 + 0 : 0)",
      ),
    );
    expect(template).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'roomsWallArea',
          coefficients: ['b', 'a'],
          finishLevels: ['ROUGH', 'LIVED_IN'],
        }),
      ],
    });
  });

  it('recognizes a zero formula as no terms', () => {
    expect(recognizeTemplate('OBJECT', formulas('0'))).toEqual({
      kind: 'composite',
      terms: [],
    });
  });

  it('recognizes quantity written without the quantity variable', () => {
    const template = recognizeTemplate('CATEGORY', {
      quantityFormula: 'wallArea * (1 + waste)',
      costFormula: 'wallArea * (1 + waste) * price',
      laborFormula: 'wallArea * coef.labor_x',
    });
    expect(template).toEqual({
      kind: 'material',
      measure: 'wallArea',
      waste: true,
      addons: [],
      labor: 'labor_x',
    });
  });

  it('recognizes a flag term that applies only when the flag is set', () => {
    const template = recognizeTemplate(
      'OBJECT',
      formulas(
        "balconyTiles ? (finishLevel == 'ROUGH' ? balconyArea * coef.a : 0) : 0",
      ),
    );
    expect(template).toEqual({
      kind: 'composite',
      terms: [
        term({
          measure: 'balconyArea',
          coefficients: ['a'],
          finishLevels: ['ROUGH'],
          flag: 'balconyTiles',
        }),
      ],
    });
  });
});

describe('unsupported formulas', () => {
  it.each([
    ['scope comparison', "scope == 'FULL' ? roomsFloorArea * coef.a : 0"],
    ['function call', 'min(roomsFloorArea, 10) * coef.a'],
    ['numeric comparison', 'totalArea > 10 ? roomsFloorArea * coef.a : 0'],
    ['flag false only', 'balconyTiles ? 0 : roomsFloorArea * coef.a'],
    ['literal multiplier', 'roomsFloorArea * (coef.a + coef.b) * 2'],
    ['duplicated coefficient sum', 'roomsFloorArea * (coef.a + coef.a)'],
    ['constant addend', 'roomsFloorArea * coef.a + coef.b'],
    ['two measures', 'roomsFloorArea * roomsWallArea * coef.a'],
    ['subtraction', 'roomsFloorArea * (coef.a - coef.b)'],
    ['division', 'roomsFloorArea / coef.a'],
    ['unknown variable', 'nothing * coef.a'],
    ['syntax error', 'roomsFloorArea *'],
  ])('rejects %s', (_name, cost) => {
    expect(recognizeTemplate('OBJECT', formulas(cost))).toBeNull();
  });

  it('rejects a non-object formula carrying labor', () => {
    expect(
      recognizeTemplate('OBJECT', {
        quantityFormula: null,
        costFormula: 'roomsFloorArea * coef.a',
        laborFormula: 'roomsFloorArea * coef.b',
      }),
    ).toBeNull();
  });

  it('rejects an addon that is not multiplied by quantity', () => {
    expect(
      recognizeTemplate('CATEGORY', {
        quantityFormula: 'floorArea',
        costFormula: 'quantity * price + coef.a',
        laborFormula: null,
      }),
    ).toBeNull();
  });

  it('rejects labor based on a different measure', () => {
    expect(
      recognizeTemplate('CATEGORY', {
        quantityFormula: 'floorArea',
        costFormula: 'quantity * price',
        laborFormula: 'wallArea * coef.a',
      }),
    ).toBeNull();
  });

  it('rejects an addon present only for one flag value', () => {
    expect(
      recognizeTemplate('CATEGORY', {
        quantityFormula: 'floorArea',
        costFormula: 'quantity * (price + (heatedFloor ? coef.a : 0))',
        laborFormula: null,
      }),
    ).toBeNull();
  });

  it('rejects a finish-level dependent material formula', () => {
    expect(
      recognizeTemplate('CATEGORY', {
        quantityFormula: 'floorArea',
        costFormula:
          "quantity * (price + (finishLevel == 'ROUGH' ? coef.a : coef.b))",
        laborFormula: null,
      }),
    ).toBeNull();
  });

  it('rejects a quantity formula on an object rule', () => {
    expect(
      recognizeTemplate('OBJECT', formulas('roomsFloorArea * coef.a', '1')),
    ).toBeNull();
  });

  it('rejects a material rule without quantity', () => {
    expect(
      recognizeTemplate('CATEGORY', formulas('quantity * price')),
    ).toBeNull();
  });
});

describe('buildFormulas', () => {
  const material = (partial: Partial<MaterialTemplate>): MaterialTemplate => ({
    kind: 'material',
    measure: 'floorArea',
    waste: false,
    addons: [],
    labor: null,
    ...partial,
  });
  const composite = (terms: Term[]): CompositeTemplate => ({
    kind: 'composite',
    terms,
  });

  it('builds plain materials', () => {
    expect(buildFormulas('CATEGORY', material({}))).toEqual({
      quantityFormula: 'floorArea',
      costFormula: 'quantity * price',
      laborFormula: null,
    });
  });

  it('builds waste, addons and labor', () => {
    expect(
      buildFormulas(
        'MATERIAL_TYPE',
        material({
          waste: true,
          labor: 'labor_floor_tile',
          addons: [
            { kind: 'coef', key: 'underlay' },
            {
              kind: 'flag',
              flag: 'heatedFloor',
              whenTrue: 'glue_heated',
              whenFalse: 'glue',
            },
          ],
        }),
      ),
    ).toEqual({
      quantityFormula: 'floorArea * (1 + waste)',
      costFormula:
        'quantity * (price + coef.underlay + (heatedFloor ? coef.glue_heated : coef.glue))',
      laborFormula: 'floorArea * coef.labor_floor_tile',
    });
  });

  it('builds pieces', () => {
    expect(
      buildFormulas(
        'CATEGORY',
        material({ measure: 'piece', labor: 'labor_door' }),
      ),
    ).toEqual({
      quantityFormula: '1',
      costFormula: 'quantity * price',
      laborFormula: 'quantity * coef.labor_door',
    });
  });

  it('builds composite terms', () => {
    expect(
      buildFormulas(
        'OBJECT',
        composite([
          term({ measure: 'roomsFloorArea', coefficients: ['a'] }),
          term({
            measure: 'roomsWallArea',
            coefficients: ['b', 'c'],
            factor: 'f',
            finishLevels: ['ROUGH', 'LIVED_IN'],
          }),
          term({
            measure: 'balconyArea',
            coefficients: ['d', 'e'],
            finishLevels: ['PRE_FINISH'],
            flag: 'balconyTiles',
          }),
          term({
            measure: 'balconyArea',
            coefficients: ['g'],
            flag: 'balconyTiles',
          }),
        ]),
      ),
    ).toEqual({
      quantityFormula: null,
      costFormula:
        "roomsFloorArea * coef.a + ((finishLevel == 'ROUGH' || finishLevel == 'LIVED_IN') ? roomsWallArea * (coef.b + coef.c) * coef.f : 0) + (balconyTiles && finishLevel == 'PRE_FINISH' ? balconyArea * (coef.d + coef.e) : 0) + (balconyTiles ? balconyArea * coef.g : 0)",
      laborFormula: null,
    });
  });

  it('builds zero for no terms', () => {
    expect(buildFormulas('SURFACE', composite([])).costFormula).toBe('0');
  });
});

describe('validateTemplate', () => {
  const keys = ['a', 'b', 'labor_x'];
  const codes = (level: RuleLevel, template: RuleTemplate, known = keys) =>
    validateTemplate(level, template, known).map((problem) => problem.code);
  const objectTerm = (partial: Partial<Term> = {}): CompositeTemplate => ({
    kind: 'composite',
    terms: [
      term({ measure: 'roomsFloorArea', coefficients: ['a'], ...partial }),
    ],
  });

  it('accepts valid templates', () => {
    expect(codes('OBJECT', objectTerm())).toEqual([]);
    expect(
      codes('CATEGORY', {
        kind: 'material',
        measure: 'floorArea',
        waste: true,
        addons: [{ kind: 'coef', key: 'b' }],
        labor: 'labor_x',
      }),
    ).toEqual([]);
  });

  it('reports measure problems', () => {
    expect(codes('OBJECT', objectTerm({ measure: 'nothing' }))).toEqual([
      'UNKNOWN_MEASURE',
    ]);
    expect(codes('OBJECT', objectTerm({ measure: 'finishLevel' }))).toEqual([
      'MEASURE_NOT_NUMERIC',
    ]);
    expect(codes('OBJECT', objectTerm({ measure: 'floorArea' }))).toEqual([
      'UNKNOWN_MEASURE',
    ]);
  });

  it('excludes price, waste and quantity from measures', () => {
    for (const measure of ['price', 'waste', 'quantity']) {
      expect(
        codes('CATEGORY', {
          kind: 'material',
          measure,
          waste: false,
          addons: [],
          labor: null,
        }),
      ).toEqual(['UNKNOWN_MEASURE']);
    }
  });

  it('reports flag problems', () => {
    expect(codes('OBJECT', objectTerm({ flag: 'nothing' }))).toEqual([
      'UNKNOWN_FLAG',
    ]);
    expect(codes('OBJECT', objectTerm({ flag: 'finishLevel' }))).toEqual([
      'FLAG_NOT_BOOLEAN',
    ]);
  });

  it('reports empty coefficients and finish levels', () => {
    expect(codes('OBJECT', objectTerm({ coefficients: [] }))).toEqual([
      'EMPTY_COEFFICIENTS',
    ]);
    expect(codes('OBJECT', objectTerm({ finishLevels: [] }))).toEqual([
      'EMPTY_FINISH_LEVELS',
    ]);
  });

  it('reports a piece with waste', () => {
    expect(
      codes('CATEGORY', {
        kind: 'material',
        measure: 'piece',
        waste: true,
        addons: [],
        labor: null,
      }),
    ).toEqual(['PIECE_WITH_WASTE']);
  });

  it('reports a kind that does not fit the level', () => {
    expect(codes('CATEGORY', objectTerm())).toEqual(['KIND_MISMATCH']);
  });

  it('reports unknown coefficients through formula validation', () => {
    expect(
      validateTemplate('OBJECT', objectTerm({ coefficients: ['zzz'] }), keys),
    ).toEqual([{ code: 'FORMULA_INVALID', subject: 'UNKNOWN_COEFFICIENT' }]);
  });

  it('reports formulas that are too long', () => {
    const long: CompositeTemplate = {
      kind: 'composite',
      terms: Array.from({ length: 30 }, () =>
        term({ measure: 'roomsFloorArea', coefficients: ['a', 'b'] }),
      ),
    };
    expect(codes('OBJECT', long)).toContain('FORMULA_TOO_LONG');
  });
});
