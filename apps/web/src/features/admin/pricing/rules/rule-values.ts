import type { RuleLevel } from '@roomwise/calc-engine';
import {
  type FormulaValues,
  formulaKindsFor,
} from '@/features/admin/pricing/formula';
import {
  type AdminRule,
  type CreateRuleBody,
  type UpdateRuleBody,
} from '@/lib/admin-api/rules';
import { ApiRequestError } from '@/lib/api/request-error';

export type RuleSurface = NonNullable<AdminRule['surface']>;

export type RuleValues = {
  level: RuleLevel;
  categoryId: string;
  materialTypeId: string;
  surface: RuleSurface | '';
  baseComponent: boolean;
  name: { en: string; uk: string };
  formulas: FormulaValues;
};

export const RULE_LEVELS: readonly RuleLevel[] = [
  'OBJECT',
  'SURFACE',
  'CATEGORY',
  'MATERIAL_TYPE',
];

export const RULE_SURFACES: readonly RuleSurface[] = [
  'FLOOR',
  'WALLS',
  'CEILING',
];

export type RuleGroupKey =
  | 'base'
  | 'object'
  | 'surface'
  | 'category'
  | 'materialType';

export const RULE_GROUPS: readonly RuleGroupKey[] = [
  'base',
  'object',
  'surface',
  'category',
  'materialType',
];

export function groupOf(rule: AdminRule): RuleGroupKey {
  switch (rule.level) {
    case 'OBJECT':
      return rule.baseComponent ? 'base' : 'object';
    case 'SURFACE':
      return 'surface';
    case 'CATEGORY':
      return 'category';
    default:
      return 'materialType';
  }
}

export const emptyRuleValues: RuleValues = {
  level: 'CATEGORY',
  categoryId: '',
  materialTypeId: '',
  surface: '',
  baseComponent: false,
  name: { en: '', uk: '' },
  formulas: { quantity: '', cost: '', labor: '' },
};

export const toRuleValues = (rule: AdminRule): RuleValues => ({
  level: rule.level,
  categoryId: rule.categoryId ?? '',
  materialTypeId: rule.materialTypeId ?? '',
  surface: rule.surface ?? '',
  baseComponent: rule.baseComponent,
  name: { en: rule.name.en, uk: rule.name.uk },
  formulas: {
    quantity: rule.quantityFormula ?? '',
    cost: rule.costFormula,
    labor: rule.laborFormula ?? '',
  },
});

export const needsCategory = (level: RuleLevel) =>
  level === 'CATEGORY' || level === 'MATERIAL_TYPE';

type FieldFailure = { path: string; code: string };

const fail = (fields: FieldFailure[]) =>
  new ApiRequestError(400, {
    error: { code: 'VALIDATION_FAILED', fields },
  });

function requireTargets(values: RuleValues) {
  const missing: FieldFailure[] = [];
  const require = (path: string, filled: boolean) => {
    if (!filled) missing.push({ path, code: 'INVALID_VALUE' });
  };
  require('categoryId', !needsCategory(values.level) ||
    values.categoryId !== '');
  require('materialTypeId', values.level !== 'MATERIAL_TYPE' ||
    values.materialTypeId !== '');
  require('surface', values.level !== 'SURFACE' || values.surface !== '');
  for (const language of ['en', 'uk'] as const) {
    if (values.name[language].trim() === '') {
      missing.push({ path: `name.${language}`, code: 'INVALID_TYPE' });
    }
  }
  if (missing.length > 0) throw fail(missing);
}

export function toUpdateBody(
  values: RuleValues,
  revision: string,
): UpdateRuleBody {
  requireTargets(values);
  const kinds = formulaKindsFor(values.level);
  const labor = values.formulas.labor.trim();
  return {
    name: values.name,
    quantityFormula: kinds.includes('quantity')
      ? values.formulas.quantity.trim()
      : null,
    costFormula: values.formulas.cost.trim(),
    laborFormula: kinds.includes('labor') && labor !== '' ? labor : null,
    baseComponent: values.level === 'OBJECT' && values.baseComponent,
    revision,
  };
}

export function toCreateBody(values: RuleValues): CreateRuleBody {
  const { revision: _revision, ...body } = toUpdateBody(values, '');
  return {
    ...body,
    level: values.level,
    categoryId: needsCategory(values.level) ? values.categoryId : null,
    materialTypeId:
      values.level === 'MATERIAL_TYPE' ? values.materialTypeId : null,
    surface:
      values.level === 'SURFACE' ? (values.surface as RuleSurface) : null,
    name: values.name,
    costFormula: values.formulas.cost.trim(),
    baseComponent: values.level === 'OBJECT' && values.baseComponent,
  };
}
