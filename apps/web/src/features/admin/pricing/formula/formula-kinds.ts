import type { FormulaKind, RuleLevel } from '@roomwise/calc-engine';

export type FormulaValues = Record<FormulaKind, string>;

export const EMPTY_FORMULAS: FormulaValues = {
  quantity: '',
  cost: '',
  labor: '',
};

const COST_ONLY: readonly FormulaKind[] = ['cost'];
const ALL_KINDS: readonly FormulaKind[] = ['quantity', 'cost', 'labor'];

export function formulaKindsFor(level: RuleLevel): readonly FormulaKind[] {
  return level === 'CATEGORY' || level === 'MATERIAL_TYPE'
    ? ALL_KINDS
    : COST_ONLY;
}

export function isFormulaRequired(kind: FormulaKind): boolean {
  return kind !== 'labor';
}
