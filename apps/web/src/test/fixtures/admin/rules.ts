import type { components } from '@/generated/api';
import { makeAdminCategories } from './catalog';
import { adminIds, makeStamp } from './ids';

type Schemas = components['schemas'];

export type AdminRule = Schemas['RuleAdminDto_Output'];
export type AdminRulesResponse = Schemas['RuleListResponseDto_Output'];

export function makeAdminRule(overrides: Partial<AdminRule> = {}): AdminRule {
  return {
    id: adminIds.rules.categoryLaminate,
    level: 'CATEGORY',
    categoryId: adminIds.categories.flooring,
    materialTypeId: null,
    surface: null,
    baseComponent: false,
    name: { en: 'Laminate installation', uk: 'Укладання ламінату' },
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'floorArea * coef.labor_per_sqm',
    coefficientKeys: ['labor_per_sqm'],
    sortOrder: 0,
    orphaned: false,
    ...makeStamp(),
    ...overrides,
  };
}

export function makeAdminRules(): AdminRulesResponse {
  const items = [
    makeAdminRule({
      id: adminIds.rules.objectBase,
      level: 'OBJECT',
      categoryId: null,
      baseComponent: true,
      name: { en: 'Base works', uk: 'Базові роботи' },
      quantityFormula: null,
      costFormula: 'totalArea * coef.putty_layers',
      laborFormula: null,
      coefficientKeys: ['putty_layers'],
    }),
    makeAdminRule(),
    makeAdminRule({
      id: adminIds.rules.materialTile,
      level: 'MATERIAL_TYPE',
      materialTypeId: adminIds.materialTypes.tile,
      name: { en: 'Tile installation', uk: 'Укладання плитки' },
      costFormula: 'quantity * (price + coef.tile_adhesive_kg_per_sqm)',
      laborFormula: null,
      coefficientKeys: ['tile_adhesive_kg_per_sqm'],
      sortOrder: 1,
    }),
    makeAdminRule({
      id: adminIds.rules.surfaceWalls,
      level: 'SURFACE',
      categoryId: null,
      surface: 'WALLS',
      name: { en: 'Wall preparation', uk: 'Підготовка стін' },
      quantityFormula: null,
      costFormula: 'surfaceArea * coef.putty_layers',
      laborFormula: null,
      coefficientKeys: ['putty_layers'],
      sortOrder: 2,
    }),
    makeAdminRule({
      id: adminIds.rules.surfaceCeiling,
      level: 'SURFACE',
      categoryId: null,
      surface: 'CEILING',
      name: { en: 'Ceiling preparation', uk: 'Підготовка стелі' },
      quantityFormula: null,
      costFormula: 'min(surfaceArea, 20) * 3',
      laborFormula: null,
      coefficientKeys: [],
      sortOrder: 3,
    }),
    makeAdminRule({
      id: adminIds.rules.orphan,
      categoryId: adminIds.categories.legacyDecor,
      name: { en: 'Legacy decor mounting', uk: 'Монтаж застарілого декору' },
      quantityFormula: 'floorArea',
      costFormula: 'quantity * 5',
      laborFormula: null,
      coefficientKeys: [],
      sortOrder: 4,
      orphaned: true,
    }),
  ];
  const ruled = new Set(
    items
      .filter((rule) => rule.level === 'CATEGORY' && !rule.orphaned)
      .map((rule) => rule.categoryId),
  );
  return {
    items,
    categoriesWithoutRule: makeAdminCategories()
      .items.filter((category) => !ruled.has(category.id))
      .map(({ id, name }) => ({ id, name })),
  };
}
