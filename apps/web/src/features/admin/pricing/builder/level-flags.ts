import { FORMULA_VARIABLES, type RuleLevel } from '@roomwise/calc-engine';

export function levelFlags(level: RuleLevel): string[] {
  return FORMULA_VARIABLES[level]
    .filter((variable) => variable.kind === 'boolean')
    .map((variable) => variable.name);
}
