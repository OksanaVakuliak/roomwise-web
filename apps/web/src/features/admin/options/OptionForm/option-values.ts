import type { LocalizedValue } from '@/components/ui';
import { isEqual } from '@/features/admin/forms/is-equal';
import type {
  AdminOption,
  CreateOptionBody,
  OptionKind,
  UpdateOptionBody,
} from '@/lib/admin-api/options';
import { ApiRequestError } from '@/lib/api/request-error';

export type Status = AdminOption['status'];
export type Unit = AdminOption['unit'];
export type Scope = AdminOption['scopes'][number];
export type PriceSource = 'fixed' | 'coefficients';

export type OptionValues = {
  name: LocalizedValue;
  description: LocalizedValue;
  priceSource: PriceSource;
  priceCents: number | null;
  coefficientKeys: string[];
  unit: Unit;
  minQuantity: string;
  maxQuantity: string;
  roomTypeIds: string[];
  scopes: Scope[];
  status: Status;
};

export const UNITS: readonly Unit[] = ['PIECE', 'ROOM_SQM', 'ROOM', 'PROJECT'];
export const SCOPES: readonly Scope[] = ['FULL', 'PARTIAL'];
export const STATUSES: readonly Status[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export function renderedFields(values: OptionValues, editing: boolean) {
  const fields = [
    'name.en',
    'name.uk',
    'description.en',
    'description.uk',
    values.priceSource === 'fixed' ? 'priceCents' : 'priceCoefficientKeys',
    'unit',
    'scopes',
  ];
  if (values.unit === 'PIECE') fields.push('minQuantity', 'maxQuantity');
  if (isPerRoom(values.unit)) fields.push('roomTypeIds');
  if (editing) fields.push('status');
  return fields;
}

export const EMPTY_VALUES: OptionValues = {
  name: { en: '', uk: '' },
  description: { en: '', uk: '' },
  priceSource: 'fixed',
  priceCents: null,
  coefficientKeys: [],
  unit: 'PROJECT',
  minQuantity: '',
  maxQuantity: '',
  roomTypeIds: [],
  scopes: ['FULL', 'PARTIAL'],
  status: 'DRAFT',
};

export const isPerRoom = (unit: Unit) => unit === 'ROOM_SQM' || unit === 'ROOM';

export const comparableValues = (values: OptionValues): OptionValues => ({
  ...values,
  priceCents: values.priceSource === 'fixed' ? values.priceCents : null,
  coefficientKeys:
    values.priceSource === 'fixed' ? [] : [...values.coefficientKeys].sort(),
  minQuantity: values.unit === 'PIECE' ? values.minQuantity : '',
  maxQuantity: values.unit === 'PIECE' ? values.maxQuantity : '',
  roomTypeIds: isPerRoom(values.unit) ? values.roomTypeIds : [],
});

export const hasUnchangedFixedPrice = (
  values: OptionValues,
  baseline: OptionValues,
) =>
  values.priceSource === 'fixed' &&
  baseline.priceSource === 'fixed' &&
  values.priceCents === baseline.priceCents;

export const costChanged = (current: OptionValues, saved: OptionValues) => {
  const values = comparableValues(current);
  const baseline = comparableValues(saved);
  return (
    values.priceSource !== baseline.priceSource ||
    (values.priceSource === 'fixed'
      ? values.priceCents !== baseline.priceCents
      : !isEqual(values.coefficientKeys, baseline.coefficientKeys)) ||
    values.unit !== baseline.unit ||
    values.minQuantity !== baseline.minQuantity ||
    values.maxQuantity !== baseline.maxQuantity ||
    !isEqual(values.roomTypeIds, baseline.roomTypeIds) ||
    !isEqual(values.scopes, baseline.scopes) ||
    values.status !== baseline.status
  );
};

export const toValues = (option: AdminOption): OptionValues => ({
  name: { en: option.name.en, uk: option.name.uk },
  description: { en: option.description.en, uk: option.description.uk },
  priceSource:
    option.priceCoefficientKeys.length > 0 ? 'coefficients' : 'fixed',
  priceCents: option.priceCents,
  coefficientKeys: [...option.priceCoefficientKeys],
  unit: option.unit,
  minQuantity: option.minQuantity === null ? '' : String(option.minQuantity),
  maxQuantity: option.maxQuantity === null ? '' : String(option.maxQuantity),
  roomTypeIds: [...option.roomTypeIds],
  scopes: SCOPES.filter((scope) => option.scopes.includes(scope)),
  status: option.status,
});

type FieldFailure = {
  path: string;
  code: string;
  params?: Record<string, unknown>;
};

const WHOLE = /^\d+$/;

export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 100;

export function validate(
  values: OptionValues,
  priceValid: boolean,
): FieldFailure[] {
  const failures: FieldFailure[] = [];
  if (values.priceSource === 'fixed') {
    if (values.priceCents === null || !priceValid) {
      failures.push({ path: 'priceCents', code: 'PRICE_REQUIRED' });
    }
  } else if (values.coefficientKeys.length === 0) {
    failures.push({ path: 'priceCoefficientKeys', code: 'PRICE_REQUIRED' });
  }
  if (values.unit === 'PIECE') {
    const min = values.minQuantity.trim();
    const max = values.maxQuantity.trim();
    const bounds = [
      ['minQuantity', min],
      ['maxQuantity', max],
    ] as const;
    for (const [path, text] of bounds) {
      if (text === '') {
        failures.push({ path, code: 'QUANTITY_BOUNDS_REQUIRED' });
      } else if (!WHOLE.test(text)) {
        failures.push({ path, code: 'INVALID_TYPE' });
      } else if (Number(text) < QUANTITY_MIN) {
        failures.push({
          path,
          code: 'TOO_SMALL',
          params: { min: QUANTITY_MIN },
        });
      } else if (Number(text) > QUANTITY_MAX) {
        failures.push({
          path,
          code: 'TOO_BIG',
          params: { max: QUANTITY_MAX },
        });
      }
    }
    if (
      failures.every(
        (failure) =>
          failure.path !== 'minQuantity' && failure.path !== 'maxQuantity',
      ) &&
      WHOLE.test(min) &&
      WHOLE.test(max) &&
      Number(min) > Number(max)
    ) {
      failures.push({
        path: 'maxQuantity',
        code: 'TOO_SMALL',
        params: { min: Number(min) },
      });
    }
  }
  if (values.scopes.length === 0) {
    failures.push({ path: 'scopes', code: 'TOO_FEW', params: { min: 1 } });
  }
  return failures;
}

export function validationError(failures: FieldFailure[]) {
  return new ApiRequestError(400, {
    error: { code: 'VALIDATION_FAILED', fields: failures },
  });
}

const common = (values: OptionValues) => {
  const fixed = values.priceSource === 'fixed';
  return {
    name: values.name,
    description: values.description,
    priceCents: fixed ? values.priceCents : null,
    priceCoefficientKeys: fixed ? [] : values.coefficientKeys,
    roomTypeIds: isPerRoom(values.unit) ? values.roomTypeIds : [],
    scopes: SCOPES.filter((scope) => values.scopes.includes(scope)),
  };
};

export function toCreateBody(
  kind: OptionKind,
  values: OptionValues,
  confirmZeroPrice: boolean,
): CreateOptionBody {
  const piece = values.unit === 'PIECE';
  return {
    ...common(values),
    kind,
    confirmZeroPrice,
    unit: values.unit,
    ...(piece
      ? {
          minQuantity: Number(values.minQuantity),
          maxQuantity: Number(values.maxQuantity),
        }
      : {}),
  };
}

export function toPatchBody(
  values: OptionValues,
  confirmZeroPrice: boolean,
  revision: string,
  lockedUnit: boolean,
  keepPrice: boolean,
): UpdateOptionBody {
  const piece = values.unit === 'PIECE';
  const { priceCents, ...rest } = common(values);
  return {
    ...rest,
    ...(keepPrice ? {} : { priceCents }),
    confirmZeroPrice,
    ...(lockedUnit ? {} : { unit: values.unit }),
    minQuantity: piece ? Number(values.minQuantity) : null,
    maxQuantity: piece ? Number(values.maxQuantity) : null,
    revision,
  };
}
