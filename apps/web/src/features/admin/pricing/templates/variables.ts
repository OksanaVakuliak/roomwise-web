import { FORMULA_VARIABLES, type RuleLevel } from '@roomwise/calc-engine';

const NON_MEASURES = new Set(['price', 'waste', 'quantity']);

export function isMaterialLevel(level: RuleLevel): boolean {
  return level === 'CATEGORY' || level === 'MATERIAL_TYPE';
}

export function levelVariable(level: RuleLevel, name: string) {
  return FORMULA_VARIABLES[level].find((variable) => variable.name === name);
}

export function allowedMeasures(level: RuleLevel): string[] {
  return FORMULA_VARIABLES[level]
    .filter(
      (variable) =>
        variable.kind === 'number' && !NON_MEASURES.has(variable.name),
    )
    .map((variable) => variable.name);
}
