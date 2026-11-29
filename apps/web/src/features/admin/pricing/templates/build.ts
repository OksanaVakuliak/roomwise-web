import {
  FORMULA_LIMITS,
  type FormulaKind,
  parse,
  type RuleLevel,
  validateFormula,
} from '@roomwise/calc-engine';
import {
  type Addon,
  FINISH_LEVELS,
  type FinishLevel,
  type MaterialTemplate,
  PIECE_MEASURE,
  type RuleFormulas,
  type RuleTemplate,
  type TemplateProblem,
  type Term,
} from './types';
import { allowedMeasures, isMaterialLevel, levelVariable } from './variables';

function addonText(addon: Addon): string {
  if (addon.kind === 'coef') {
    return `coef.${addon.key}`;
  }
  return `(${addon.flag} ? coef.${addon.whenTrue} : coef.${addon.whenFalse})`;
}

function buildMaterial(template: MaterialTemplate): RuleFormulas {
  const piece = template.measure === PIECE_MEASURE;
  let quantityFormula = template.measure;
  if (piece) {
    quantityFormula = '1';
  } else if (template.waste) {
    quantityFormula = `${template.measure} * (1 + waste)`;
  }
  const price =
    template.addons.length === 0
      ? 'price'
      : `(price + ${template.addons.map(addonText).join(' + ')})`;
  const base = piece ? 'quantity' : template.measure;
  return {
    quantityFormula,
    costFormula: `quantity * ${price}`,
    laborFormula:
      template.labor === null ? null : `${base} * coef.${template.labor}`,
  };
}

function finishPart(levels: readonly FinishLevel[]): string | null {
  if (levels.length === FINISH_LEVELS.length) {
    return null;
  }
  const checks = levels.map((level) => `finishLevel == '${level}'`);
  return checks.length === 1 ? checks[0] : `(${checks.join(' || ')})`;
}

function termText(term: Term): string {
  if (term.finishLevels.length === 0 || term.coefficients.length === 0) {
    return '0';
  }
  const group =
    term.coefficients.length === 1
      ? `coef.${term.coefficients[0]}`
      : `(${term.coefficients.map((key) => `coef.${key}`).join(' + ')})`;
  const factor = term.factor === null ? '' : ` * coef.${term.factor}`;
  const body = `${term.measure} * ${group}${factor}`;
  const parts = [term.flag, finishPart(term.finishLevels)].filter(
    (part): part is string => part !== null,
  );
  if (parts.length === 0) {
    return body;
  }
  return `(${parts.join(' && ')} ? ${body} : 0)`;
}

export function buildFormulas(
  _level: RuleLevel,
  template: RuleTemplate,
): RuleFormulas {
  if (template.kind === 'material') {
    return buildMaterial(template);
  }
  return {
    quantityFormula: null,
    costFormula:
      template.terms.length === 0
        ? '0'
        : template.terms.map(termText).join(' + '),
    laborFormula: null,
  };
}

function checkMeasure(
  level: RuleLevel,
  measure: string,
  problems: TemplateProblem[],
): void {
  if (allowedMeasures(level).includes(measure)) {
    return;
  }
  const variable = levelVariable(level, measure);
  const notNumeric = variable !== undefined && variable.kind !== 'number';
  problems.push({
    code: notNumeric ? 'MEASURE_NOT_NUMERIC' : 'UNKNOWN_MEASURE',
    subject: measure,
  });
}

function checkFlag(
  level: RuleLevel,
  flag: string,
  problems: TemplateProblem[],
): void {
  const variable = levelVariable(level, flag);
  if (!variable) {
    problems.push({ code: 'UNKNOWN_FLAG', subject: flag });
  } else if (variable.kind !== 'boolean') {
    problems.push({ code: 'FLAG_NOT_BOOLEAN', subject: flag });
  }
}

function checkKey(key: string, problems: TemplateProblem[]): void {
  if (key.trim() === '') {
    problems.push({ code: 'EMPTY_KEY', subject: null });
  }
}

function checkMaterial(
  level: RuleLevel,
  template: MaterialTemplate,
  problems: TemplateProblem[],
): void {
  const piece = template.measure === PIECE_MEASURE;
  if (!piece) {
    checkMeasure(level, template.measure, problems);
  }
  if (piece && template.waste) {
    problems.push({ code: 'PIECE_WITH_WASTE', subject: null });
  }
  if (template.labor !== null) {
    checkKey(template.labor, problems);
  }
  for (const addon of template.addons) {
    if (addon.kind === 'coef') {
      checkKey(addon.key, problems);
    } else {
      checkFlag(level, addon.flag, problems);
      checkKey(addon.whenTrue, problems);
      checkKey(addon.whenFalse, problems);
    }
  }
}

function checkComposite(
  level: RuleLevel,
  terms: readonly Term[],
  problems: TemplateProblem[],
): void {
  for (const term of terms) {
    checkMeasure(level, term.measure, problems);
    if (term.coefficients.length === 0) {
      problems.push({ code: 'EMPTY_COEFFICIENTS', subject: term.measure });
    }
    if (term.finishLevels.length === 0) {
      problems.push({ code: 'EMPTY_FINISH_LEVELS', subject: term.measure });
    }
    for (const key of term.coefficients) {
      checkKey(key, problems);
    }
    if (term.factor !== null) {
      checkKey(term.factor, problems);
    }
    if (term.flag !== null) {
      checkFlag(level, term.flag, problems);
    }
  }
}

function checkFormula(
  level: RuleLevel,
  kind: FormulaKind,
  source: string,
  coefficientKeys: readonly string[],
  problems: TemplateProblem[],
): void {
  if (source.length > FORMULA_LIMITS.maxLength) {
    problems.push({ code: 'FORMULA_TOO_LONG', subject: kind });
    return;
  }
  const parsed = parse(source);
  if (!parsed.ok) {
    problems.push({
      code:
        parsed.error.code === 'FORMULA_TOO_COMPLEX'
          ? 'FORMULA_TOO_COMPLEX'
          : 'FORMULA_INVALID',
      subject: kind,
    });
    return;
  }
  const result = validateFormula({ level, kind, source, coefficientKeys });
  if (!result.valid) {
    problems.push({
      code: 'FORMULA_INVALID',
      subject: result.errors[0]?.code ?? kind,
    });
  }
}

export function validateTemplate(
  level: RuleLevel,
  template: RuleTemplate,
  coefficientKeys: readonly string[],
): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  if ((template.kind === 'material') !== isMaterialLevel(level)) {
    problems.push({ code: 'KIND_MISMATCH', subject: template.kind });
    return problems;
  }
  if (template.kind === 'material') {
    checkMaterial(level, template, problems);
  } else {
    checkComposite(level, template.terms, problems);
  }
  if (problems.length > 0) {
    return problems;
  }
  const formulas = buildFormulas(level, template);
  if (formulas.quantityFormula !== null) {
    checkFormula(
      level,
      'quantity',
      formulas.quantityFormula,
      coefficientKeys,
      problems,
    );
  }
  checkFormula(level, 'cost', formulas.costFormula, coefficientKeys, problems);
  if (formulas.laborFormula !== null) {
    checkFormula(
      level,
      'labor',
      formulas.laborFormula,
      coefficientKeys,
      problems,
    );
  }
  return problems;
}
