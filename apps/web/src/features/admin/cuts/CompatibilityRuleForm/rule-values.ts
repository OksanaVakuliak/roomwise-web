import type { LocalizedValue } from '@/components/ui';
import type {
  AdminCompatibilityRule,
  CreateCompatibilityRuleBody,
  UpdateCompatibilityRuleBody,
} from '@/lib/admin-api/cuts';
import { ApiRequestError } from '@/lib/api/request-error';

type Context = AdminCompatibilityRule['context'];

export type Surface = AdminCompatibilityRule['subject']['surface'];
export type Severity = AdminCompatibilityRule['severity'];
export type Attribute = AdminCompatibilityRule['requires']['attribute'];
export type RoomTypeCode = NonNullable<Context['roomTypeCodes']>[number];

export const SURFACES: readonly Surface[] = ['FLOOR', 'WALLS', 'CEILING'];
export const SEVERITIES: readonly Severity[] = ['PROBLEM', 'HINT'];
export const ATTRIBUTES: readonly Attribute[] = [
  'heatedFloorCompatible',
  'moistureResistant',
  'maxWeightKgSqm',
];
export const ROOM_TYPES: readonly RoomTypeCode[] = [
  'LIVING_ROOM',
  'BEDROOM',
  'KITCHEN',
  'KITCHEN_LIVING',
  'BATHROOM',
  'HALLWAY',
  'STORAGE',
];

export const isNumeric = (attribute: Attribute) =>
  attribute === 'maxWeightKgSqm';

export type RuleValues = {
  key: string;
  severity: Severity;
  surface: Surface;
  categoryId: string;
  materialTypeId: string;
  heatedFloor: boolean;
  roomTypeCodes: string[];
  optionIds: string[];
  layerKeys: string[];
  surfaceLayerKeys: string[];
  attribute: Attribute;
  equals: 'true' | 'false';
  max: string;
  title: LocalizedValue;
  text: LocalizedValue;
  suggestion: LocalizedValue;
  tagOk: LocalizedValue;
  tagBad: LocalizedValue;
  enabled: boolean;
};

const blank = (): LocalizedValue => ({ en: '', uk: '' });

export const emptyValues: RuleValues = {
  key: '',
  severity: 'PROBLEM',
  surface: 'FLOOR',
  categoryId: '',
  materialTypeId: '',
  heatedFloor: false,
  roomTypeCodes: [],
  optionIds: [],
  layerKeys: [],
  surfaceLayerKeys: [],
  attribute: 'heatedFloorCompatible',
  equals: 'true',
  max: '',
  title: blank(),
  text: blank(),
  suggestion: blank(),
  tagOk: blank(),
  tagBad: blank(),
  enabled: true,
};

const pair = (en: string, uk: string): LocalizedValue => ({ en, uk });

export const toValues = (rule: AdminCompatibilityRule): RuleValues => {
  const { subject, context, requires, message, tag } = rule;
  return {
    key: rule.key,
    severity: rule.severity,
    surface: subject.surface,
    categoryId: subject.categoryId ?? '',
    materialTypeId: subject.materialTypeId ?? '',
    heatedFloor: context.heatedFloor === true,
    roomTypeCodes: [...(context.roomTypeCodes ?? [])],
    optionIds: [...(context.optionIds ?? [])],
    layerKeys: [...(context.layerKeys ?? [])],
    surfaceLayerKeys: [...(context.surfaceLayerKeys ?? [])],
    attribute: requires.attribute,
    equals: requires.equals === false ? 'false' : 'true',
    max: requires.max === undefined ? '' : String(requires.max),
    title: pair(message.en.title, message.uk.title),
    text: pair(message.en.text, message.uk.text),
    suggestion: pair(message.en.suggestion, message.uk.suggestion),
    tagOk: pair(tag.ok.en, tag.ok.uk),
    tagBad: pair(tag.bad.en, tag.bad.uk),
    enabled: rule.enabled,
  };
};

type Fields = Omit<CreateCompatibilityRuleBody, 'enabled'> & {
  enabled: boolean;
};

const toFields = (values: RuleValues): Fields => {
  const context: Context = {
    ...(values.heatedFloor ? { heatedFloor: true as const } : {}),
    ...(values.roomTypeCodes.length > 0
      ? { roomTypeCodes: values.roomTypeCodes as RoomTypeCode[] }
      : {}),
    ...(values.layerKeys.length > 0 ? { layerKeys: values.layerKeys } : {}),
    ...(values.surfaceLayerKeys.length > 0
      ? { surfaceLayerKeys: values.surfaceLayerKeys }
      : {}),
    ...(values.optionIds.length > 0 ? { optionIds: values.optionIds } : {}),
  };
  const message = (language: 'en' | 'uk') => ({
    title: values.title[language],
    text: values.text[language],
    suggestion: values.suggestion[language],
  });
  return {
    key: values.key.trim(),
    severity: values.severity,
    subject: {
      surface: values.surface,
      ...(values.categoryId ? { categoryId: values.categoryId } : {}),
      ...(values.materialTypeId
        ? { materialTypeId: values.materialTypeId }
        : {}),
    },
    context,
    requires: isNumeric(values.attribute)
      ? {
          attribute: values.attribute,
          max: Number(values.max.trim().replace(',', '.')),
        }
      : { attribute: values.attribute, equals: values.equals === 'true' },
    message: { en: message('en'), uk: message('uk') },
    tag: {
      ok: { en: values.tagOk.en, uk: values.tagOk.uk },
      bad: { en: values.tagBad.en, uk: values.tagBad.uk },
    },
    enabled: values.enabled,
  };
};

export const toCreateBody = (values: RuleValues): CreateCompatibilityRuleBody =>
  toFields(values);

export const toPatchBody = (
  values: RuleValues,
  revision: string,
): UpdateCompatibilityRuleBody => ({ ...toFields(values), revision });

type FieldFailure = { path: string; code: string; params?: unknown };

const LANGUAGES = ['en', 'uk'] as const;
const TRANSLATED = ['title', 'text', 'suggestion', 'tagOk', 'tagBad'] as const;

export function toValuePath(path: string) {
  if (path === 'requires.max') return 'max';
  const message = /^message\.(en|uk)\.(title|text|suggestion)$/.exec(path);
  if (message) return `${message[2]}.${message[1]}`;
  const field = /^message\.(title|text|suggestion)\.(en|uk)$/.exec(path);
  if (field) return `${field[1]}.${field[2]}`;
  const tag = /^tag\.(ok|bad)\.(en|uk)$/.exec(path);
  if (tag) return `${tag[1] === 'ok' ? 'tagOk' : 'tagBad'}.${tag[2]}`;
  return path;
}

export function assertValid(values: RuleValues) {
  const fields: FieldFailure[] = [];
  if (values.key.trim() === '') {
    fields.push({ path: 'key', code: 'TOO_SHORT', params: { min: 1 } });
  }
  if (isNumeric(values.attribute)) {
    const max = values.max.trim().replace(',', '.');
    if (max === '' || !Number.isFinite(Number(max)) || Number(max) <= 0) {
      fields.push({ path: 'max', code: 'INVALID_VALUE' });
    }
  }
  if (values.enabled) {
    for (const field of TRANSLATED) {
      for (const language of LANGUAGES) {
        if (values[field][language].trim() === '') {
          fields.push({
            path: `${field}.${language}`,
            code: 'TOO_SHORT',
            params: { min: 1 },
          });
        }
      }
    }
  }
  if (fields.length > 0) {
    throw new ApiRequestError(400, {
      error: { code: 'VALIDATION_FAILED', fields },
    });
  }
}
