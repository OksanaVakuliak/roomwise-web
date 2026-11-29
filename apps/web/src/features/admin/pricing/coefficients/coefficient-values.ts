import type {
  AdminCoefficient,
  CoefficientGroup,
} from '@/lib/admin-api/coefficients';
import { ApiRequestError } from '@/lib/api/request-error';

export type CoefficientValues = {
  key: string;
  name: { en: string; uk: string };
  value: string;
  unit: { en: string; uk: string };
  group: CoefficientGroup;
};

export const GROUPS: readonly CoefficientGroup[] = [
  'LABOR',
  'PREPARATION',
  'ROUGH_MATERIAL',
  'ENGINEERING',
  'MATERIAL_EXTRA',
];

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,40}$/;
const VALUE_MAX = 99_999_999.9999;
const VALUE_STEP = 10_000;

export const emptyValues: CoefficientValues = {
  key: '',
  name: { en: '', uk: '' },
  value: '0',
  unit: { en: '', uk: '' },
  group: 'MATERIAL_EXTRA',
};

export const toValues = (coefficient: AdminCoefficient): CoefficientValues => ({
  key: coefficient.key,
  name: { en: coefficient.name.en, uk: coefficient.name.uk },
  value: String(coefficient.value),
  unit: { en: coefficient.unit.en, uk: coefficient.unit.uk },
  group: coefficient.group,
});

type FieldFailure = { path: string; code: string; params?: unknown };

const fail = (fields: FieldFailure[]) =>
  new ApiRequestError(400, {
    error: { code: 'VALIDATION_FAILED', fields },
  });

function checkValue(raw: string): number | FieldFailure {
  const value = raw.trim() === '' ? Number.NaN : Number(raw.replace(',', '.'));
  if (Number.isNaN(value)) return { path: 'value', code: 'INVALID_TYPE' };
  if (value < 0) {
    return { path: 'value', code: 'TOO_SMALL', params: { min: 0 } };
  }
  if (value > VALUE_MAX) {
    return { path: 'value', code: 'TOO_BIG', params: { max: VALUE_MAX } };
  }
  if (Math.abs(value * VALUE_STEP - Math.round(value * VALUE_STEP)) > 1e-6) {
    return { path: 'value', code: 'NOT_MULTIPLE_OF' };
  }
  return value;
}

export function validate(
  values: CoefficientValues,
  keyChanged: boolean,
): number {
  const failures: FieldFailure[] = [];
  if (keyChanged && !KEY_PATTERN.test(values.key)) {
    failures.push({ path: 'key', code: 'INVALID_FORMAT' });
  }
  for (const language of ['en', 'uk'] as const) {
    if (values.name[language].trim() === '') {
      failures.push({ path: `name.${language}`, code: 'TRANSLATION_MISSING' });
    }
  }
  const value = checkValue(values.value);
  if (typeof value !== 'number') failures.push(value);
  if (failures.length > 0) throw fail(failures);
  return value as number;
}
