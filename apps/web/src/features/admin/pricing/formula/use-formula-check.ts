import {
  FORMULA_FUNCTIONS,
  FORMULA_VARIABLES,
  type FormulaError,
  type FormulaKind,
  previewRule,
  type RuleLevel,
  type RulePreview,
  suggestNearest,
  validateFormula,
} from '@roomwise/calc-engine';
import { useCallback, useMemo, useState } from 'react';
import {
  type AdminCoefficient,
  useCoefficients,
} from '@/lib/admin-api/coefficients';
import type { FormulaError as ServerFormulaError } from '@/lib/admin-api/errors';
import { useValidateFormulas } from '@/lib/admin-api/rules';
import {
  type FormulaValues,
  formulaKindsFor,
  isFormulaRequired,
} from './formula-kinds';
import { type PreviewSample, toRuleSample } from './preview-sample';

export type FormulaErrors = Record<FormulaKind, FormulaError[]>;
export type PreviewProblem = 'DIVISION_BY_ZERO' | 'NEGATIVE';
export type CoefficientsStatus = 'loading' | 'error' | 'ready';

export type FormulaCheckInput = {
  level: RuleLevel;
  values: FormulaValues;
  sample: PreviewSample;
};

export type FormulaCheck = {
  kinds: readonly FormulaKind[];
  errors: FormulaErrors;
  preview: RulePreview | null;
  previewProblem: PreviewProblem | null;
  coefficients: AdminCoefficient[];
  coefficientsStatus: CoefficientsStatus;
  retryCoefficients: () => void;
  complete: boolean;
  canSave: boolean;
  checking: boolean;
  serverRejected: boolean;
  checkOnServer: () => Promise<boolean>;
  applyServerErrors: (errors: readonly ServerFormulaError[]) => void;
};

const NO_COEFFICIENTS: AdminCoefficient[] = [];

function emptyErrors(): FormulaErrors {
  return { quantity: [], cost: [], labor: [] };
}

function errorKey(error: FormulaError) {
  return `${error.code}:${error.position}:${error.length}`;
}

function placeServerErrors(
  errors: readonly ServerFormulaError[],
  values: FormulaValues,
) {
  const placed = emptyErrors();
  for (const { formula, ...error } of errors) {
    const shift = values[formula].length - values[formula].trimStart().length;
    placed[formula].push({
      ...error,
      position: error.position + shift,
    } as FormulaError);
  }
  return placed;
}

function mergeErrors(client: FormulaError[], server: FormulaError[]) {
  const seen = new Set(client.map(errorKey));
  return [...client, ...server.filter((error) => !seen.has(errorKey(error)))];
}

function suggestionSource(
  error: FormulaError,
  variableNames: readonly string[],
  coefficientKeys: readonly string[],
): { name: unknown; candidates: readonly string[] } {
  switch (error.code) {
    case 'UNKNOWN_COEFFICIENT':
      return { name: error.params?.key, candidates: coefficientKeys };
    case 'UNKNOWN_FUNCTION':
      return { name: error.params?.name, candidates: FORMULA_FUNCTIONS };
    case 'UNKNOWN_VARIABLE':
      return { name: error.params?.name, candidates: variableNames };
    default:
      return { name: undefined, candidates: [] };
  }
}

function withSuggestion(
  error: FormulaError,
  variableNames: readonly string[],
  coefficientKeys: readonly string[],
): FormulaError {
  if (error.params?.suggestion !== undefined) return error;
  const { name, candidates } = suggestionSource(
    error,
    variableNames,
    coefficientKeys,
  );
  if (typeof name !== 'string') return error;
  const suggestion = suggestNearest(name, candidates);
  return suggestion === undefined
    ? error
    : { ...error, params: { ...error.params, suggestion } };
}

function previewProblemOf(preview: RulePreview | null): PreviewProblem | null {
  if (preview?.error?.code !== 'FORMULA_RUNTIME_ERROR') return null;
  const reason = preview.error.params?.reason;
  return reason === 'DIVISION_BY_ZERO' || reason === 'NEGATIVE' ? reason : null;
}

export function useFormulaCheck({
  level,
  values,
  sample,
}: FormulaCheckInput): FormulaCheck {
  const kinds = formulaKindsFor(level);
  const query = useCoefficients();
  const { refetch } = query;
  const { mutateAsync, isPending } = useValidateFormulas();
  const [serverResult, setServerResult] = useState<{
    snapshot: string;
    errors: FormulaErrors;
  } | null>(null);

  const [rejectedSnapshot, setRejectedSnapshot] = useState<string | null>(null);

  const coefficients = query.data ?? NO_COEFFICIENTS;
  const coefficientsStatus: CoefficientsStatus =
    query.data !== undefined ? 'ready' : query.isError ? 'error' : 'loading';
  const ready = coefficientsStatus === 'ready';
  const coefficientKeys = useMemo(
    () => coefficients.map((coefficient) => coefficient.key),
    [coefficients],
  );
  const snapshot = JSON.stringify([
    level,
    kinds.map((kind) => values[kind]),
    coefficientKeys,
  ]);

  const clientErrors = useMemo(() => {
    const result = emptyErrors();
    for (const kind of kinds) {
      const source = values[kind];
      if (source.trim() === '') continue;
      result[kind] = validateFormula({
        level,
        kind,
        source,
        coefficientKeys,
      }).errors.filter(
        (error) => ready || error.code !== 'UNKNOWN_COEFFICIENT',
      );
    }
    return result;
  }, [level, kinds, values, coefficientKeys, ready]);

  const errors = useMemo(() => {
    const variableNames = FORMULA_VARIABLES[level].map(({ name }) => name);
    const fromServer =
      serverResult?.snapshot === snapshot ? serverResult.errors : null;
    const merged = emptyErrors();
    for (const kind of kinds) {
      merged[kind] = mergeErrors(
        clientErrors[kind],
        fromServer?.[kind] ?? [],
      ).map((error) => withSuggestion(error, variableNames, coefficientKeys));
    }
    return merged;
  }, [level, kinds, clientErrors, serverResult, snapshot, coefficientKeys]);

  const complete = kinds.every(
    (kind) => !isFormulaRequired(kind) || values[kind].trim() !== '',
  );
  const hasErrors = kinds.some((kind) => errors[kind].length > 0);

  const preview = useMemo(() => {
    const clean = kinds.every((kind) => clientErrors[kind].length === 0);
    if (!ready || !complete || !clean) return null;
    const labor = values.labor.trim();
    return previewRule({
      level,
      quantityFormula: kinds.includes('quantity')
        ? values.quantity.trim()
        : null,
      costFormula: values.cost.trim(),
      laborFormula: kinds.includes('labor') && labor !== '' ? labor : null,
      coefficients: Object.fromEntries(
        coefficients.map(({ key, value }) => [key, value]),
      ),
      sample: toRuleSample(sample),
    });
  }, [
    level,
    kinds,
    values,
    clientErrors,
    ready,
    complete,
    coefficients,
    sample,
  ]);

  const previewProblem = previewProblemOf(preview);

  const checkOnServer = useCallback(async () => {
    const labor = values.labor.trim();
    const result = await mutateAsync({
      level,
      quantityFormula: kinds.includes('quantity')
        ? values.quantity.trim()
        : null,
      costFormula: values.cost.trim(),
      laborFormula: kinds.includes('labor') && labor !== '' ? labor : null,
    });
    const fromServer = placeServerErrors(result.errors, values);
    setServerResult({ snapshot, errors: fromServer });
    const passed =
      result.valid &&
      result.errors.length === 0 &&
      kinds.every((kind) => clientErrors[kind].length === 0);
    const shown = kinds.some(
      (kind) => fromServer[kind].length > 0 || clientErrors[kind].length > 0,
    );
    setRejectedSnapshot(!passed && !shown ? snapshot : null);
    return passed;
  }, [level, kinds, values, snapshot, clientErrors, mutateAsync]);

  const applyServerErrors = useCallback(
    (errors: readonly ServerFormulaError[]) => {
      setServerResult({ snapshot, errors: placeServerErrors(errors, values) });
      setRejectedSnapshot(null);
    },
    [snapshot, values],
  );

  const retryCoefficients = useCallback(() => void refetch(), [refetch]);

  return {
    kinds,
    errors,
    preview,
    previewProblem,
    coefficients,
    coefficientsStatus,
    retryCoefficients,
    complete,
    canSave: ready && complete && !hasErrors && previewProblem === null,
    checking: isPending,
    serverRejected: rejectedSnapshot === snapshot,
    checkOnServer,
    applyServerErrors,
  };
}
