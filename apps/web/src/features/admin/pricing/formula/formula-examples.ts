import type { FormulaKind, RuleLevel } from '@roomwise/calc-engine';

export const FORMULA_EXAMPLES: Record<
  RuleLevel,
  Partial<Record<FormulaKind, string>>
> = {
  OBJECT: { cost: 'totalArea * 120 + balconyArea * 80' },
  SURFACE: { cost: 'surfaceArea * 12' },
  CATEGORY: {
    quantity: 'floorArea * (1 + waste)',
    cost: 'quantity * price',
    labor: 'quantity * 8',
  },
  MATERIAL_TYPE: {
    quantity: 'wallArea * (1 + waste)',
    cost: 'quantity * price',
  },
};
