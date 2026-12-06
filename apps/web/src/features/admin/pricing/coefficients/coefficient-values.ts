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

const stripTrailingZeros = (text: string) =>
  /^\d+[.,]\d+$/.test(text)
    ? text.replace(/0+$/, '').replace(/[.,]$/, '')
    : text;

function checkValue(raw: string): number | FieldFailure {
  const text = stripTrailingZeros(raw.trim());
  if (/^-\d+(?:[.,]\d+)?$/.test(text)) {
    return { path: 'value', code: 'TOO_SMALL', params: { min: 0 } };
  }
  if (/^\d+[.,]\d{5,}$/.test(text)) {
    return { path: 'value', code: 'NOT_MULTIPLE_OF' };
  }
  if (!/^\d+(?:[.,]\d{1,4})?$/.test(text)) {
    return { path: 'value', code: 'INVALID_TYPE' };
  }
  const value = Number(text.replace(',', '.'));
  if (value > VALUE_MAX) {
    return { path: 'value', code: 'TOO_BIG', params: { max: VALUE_MAX } };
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
      failures.push({ path: `name.${language}`, code: 'INVALID_TYPE' });
    }
  }
  const value = checkValue(values.value);
  if (typeof value !== 'number') failures.push(value);
  if (failures.length > 0) throw fail(failures);
  return value as number;
}
