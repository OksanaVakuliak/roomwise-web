export const FINISH_LEVELS = ['ROUGH', 'PRE_FINISH', 'LIVED_IN'] as const;

export type FinishLevel = (typeof FINISH_LEVELS)[number];

export const PIECE_MEASURE = 'piece';

export type Addon =
  | { kind: 'coef'; key: string }
  | { kind: 'flag'; flag: string; whenTrue: string; whenFalse: string };

export type MaterialTemplate = {
  kind: 'material';
  measure: string;
  waste: boolean;
  addons: Addon[];
  labor: string | null;
};

export type Term = {
  measure: string;
  coefficients: string[];
  factor: string | null;
  finishLevels: FinishLevel[];
  flag: string | null;
};

export type CompositeTemplate = { kind: 'composite'; terms: Term[] };

export type RuleTemplate = MaterialTemplate | CompositeTemplate;

export type RuleFormulas = {
  quantityFormula: string | null;
  costFormula: string;
  laborFormula: string | null;
};

export type TemplateProblemCode =
  | 'KIND_MISMATCH'
  | 'UNKNOWN_MEASURE'
  | 'MEASURE_NOT_NUMERIC'
  | 'UNKNOWN_FLAG'
  | 'FLAG_NOT_BOOLEAN'
  | 'EMPTY_KEY'
  | 'EMPTY_COEFFICIENTS'
  | 'EMPTY_FINISH_LEVELS'
  | 'PIECE_WITH_WASTE'
  | 'FORMULA_TOO_LONG'
  | 'FORMULA_TOO_COMPLEX'
  | 'FORMULA_INVALID';

export type TemplateProblem = {
  code: TemplateProblemCode;
  subject: string | null;
};
