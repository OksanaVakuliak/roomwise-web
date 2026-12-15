import type { LocalizedValue } from '@/components/ui';
import type {
  AdminLayerTemplate,
  CreateLayerTemplateBody,
  UpdateLayerTemplateBody,
} from '@/lib/admin-api/cuts';
import { ApiRequestError } from '@/lib/api/request-error';

type Layer = AdminLayerTemplate['layers'][number];

export type Surface = AdminLayerTemplate['surface'];
export type Status = AdminLayerTemplate['status'];
export type Hatch = Layer['hatch'];
export type BindingKind = Layer['binding']['kind'];
export type ExistingFrom = Layer['existingFrom'][number];
export type LayerRole = Layer['role'];

export const SURFACES: readonly Surface[] = ['FLOOR', 'WALLS', 'CEILING'];
export const HATCHES: readonly Hatch[] = [
  'wood',
  'glue',
  'cable',
  'screed',
  'concrete',
  'plaster',
  'putty',
  'paint',
  'tile',
  'gypsum',
  'insulation',
  'pipe',
  'air',
  'membrane',
  'brick',
];
export const BINDING_KINDS: readonly BindingKind[] = [
  'FINISH',
  'ACCESSORY',
  'PREP',
  'BASE',
  'OPTION',
  'NONE',
];
export const EXISTING_FROM: readonly ExistingFrom[] = [
  'ROUGH',
  'PRE_FINISH',
  'LIVED_IN',
];
export const ROLES: readonly LayerRole[] = ['LAYER', 'INSERT'];

export const hasTarget = (kind: BindingKind) =>
  kind === 'ACCESSORY' ||
  kind === 'PREP' ||
  kind === 'BASE' ||
  kind === 'OPTION';

export type LayerValue = {
  uid: string;
  key: string;
  name: LocalizedValue;
  hatch: Hatch;
  thickness: string;
  bindingKind: BindingKind;
  targetId: string;
  existingFrom: ExistingFrom[];
  role: LayerRole;
  heatedFloorOnly: boolean;
  whenOptionId: string;
};

export type TemplateValues = {
  surface: Surface;
  categoryId: string;
  materialTypeId: string;
  name: LocalizedValue;
  layers: LayerValue[];
};

export const emptyValues: TemplateValues = {
  surface: 'FLOOR',
  categoryId: '',
  materialTypeId: '',
  name: { en: '', uk: '' },
  layers: [],
};

export const newLayer = (uid: string): LayerValue => ({
  uid,
  key: '',
  name: { en: '', uk: '' },
  hatch: 'concrete',
  thickness: '',
  bindingKind: 'NONE',
  targetId: '',
  existingFrom: [],
  role: 'LAYER',
  heatedFloorOnly: false,
  whenOptionId: '',
});

const targetOf = (binding: Layer['binding']): string => {
  switch (binding.kind) {
    case 'ACCESSORY':
      return binding.coefficientKey;
    case 'PREP':
      return binding.ruleId ?? '';
    case 'BASE':
      return binding.ruleId;
    case 'OPTION':
      return binding.optionId;
    default:
      return '';
  }
};

const toLayerValue = (layer: Layer, index: number): LayerValue => ({
  uid: `saved-${index}`,
  key: layer.key,
  name: { en: layer.name.en, uk: layer.name.uk },
  hatch: layer.hatch,
  thickness: layer.thicknessMm === undefined ? '' : String(layer.thicknessMm),
  bindingKind: layer.binding.kind,
  targetId: targetOf(layer.binding),
  existingFrom: EXISTING_FROM.filter((stage) =>
    layer.existingFrom.includes(stage),
  ),
  role: layer.role,
  heatedFloorOnly: layer.when?.heatedFloor === true,
  whenOptionId: layer.when?.optionId ?? '',
});

export const toValues = (template: AdminLayerTemplate): TemplateValues => ({
  surface: template.surface,
  categoryId: template.categoryId ?? '',
  materialTypeId: template.materialTypeId ?? '',
  name: { en: template.name.en, uk: template.name.uk },
  layers: template.layers.map(toLayerValue),
});

export const comparable = (values: TemplateValues): TemplateValues => ({
  ...values,
  layers: values.layers.map((layer) => ({ ...layer, uid: '' })),
});

const toBinding = (layer: LayerValue): Layer['binding'] => {
  switch (layer.bindingKind) {
    case 'ACCESSORY':
      return { kind: 'ACCESSORY', coefficientKey: layer.targetId };
    case 'PREP':
      return layer.targetId
        ? { kind: 'PREP', ruleId: layer.targetId }
        : { kind: 'PREP' };
    case 'BASE':
      return { kind: 'BASE', ruleId: layer.targetId };
    case 'OPTION':
      return { kind: 'OPTION', optionId: layer.targetId };
    case 'FINISH':
      return { kind: 'FINISH' };
    default:
      return { kind: 'NONE' };
  }
};

const toLayer = (layer: LayerValue): Layer => {
  const thickness = Number(layer.thickness);
  const when = {
    ...(layer.heatedFloorOnly ? { heatedFloor: true } : {}),
    ...(layer.whenOptionId ? { optionId: layer.whenOptionId } : {}),
  };
  return {
    key: layer.key.trim(),
    name: layer.name,
    hatch: layer.hatch,
    ...(layer.thickness.trim() !== '' ? { thicknessMm: thickness } : {}),
    binding: toBinding(layer),
    existingFrom: EXISTING_FROM.filter((stage) =>
      layer.existingFrom.includes(stage),
    ),
    ...(Object.keys(when).length > 0 ? { when } : {}),
    role: layer.role,
  };
};

export const toCreateBody = (
  values: TemplateValues,
): CreateLayerTemplateBody => ({
  surface: values.surface,
  ...(values.categoryId ? { categoryId: values.categoryId } : {}),
  ...(values.materialTypeId ? { materialTypeId: values.materialTypeId } : {}),
  name: values.name,
  layers: values.layers.map(toLayer),
});

export const toPatchBody = (
  values: TemplateValues,
  revision: string,
): UpdateLayerTemplateBody => ({
  name: values.name,
  layers: values.layers.map(toLayer),
  revision,
});

type FieldFailure = { path: string; code: string; params?: unknown };

const invalid = (fields: FieldFailure[]) =>
  new ApiRequestError(400, {
    error: { code: 'VALIDATION_FAILED', fields },
  });

export function assertValid(values: TemplateValues, publish: boolean) {
  const fields: FieldFailure[] = [];
  const seen = new Set<string>();
  values.layers.forEach((layer, index) => {
    const key = layer.key.trim();
    if (key === '') {
      fields.push({
        path: `layers.${index}.key`,
        code: 'TOO_SHORT',
        params: { min: 1 },
      });
    } else if (seen.has(key)) {
      fields.push({ path: `layers.${index}.key`, code: 'KEY_TAKEN' });
    }
    seen.add(key);
    if (hasTarget(layer.bindingKind) && layer.bindingKind !== 'PREP') {
      if (!layer.targetId) {
        fields.push({
          path: `layers.${index}.targetId`,
          code: 'INVALID_VALUE',
        });
      }
    }
    const thickness = layer.thickness.trim();
    if (
      thickness !== '' &&
      (!Number.isInteger(Number(thickness)) || Number(thickness) <= 0)
    ) {
      fields.push({
        path: `layers.${index}.thickness`,
        code: 'INVALID_VALUE',
      });
    }
  });
  if (fields.length > 0) throw invalid(fields);
  if (!publish) return;
  const missing: string[] = [];
  for (const language of ['en', 'uk'] as const) {
    if (values.name[language].trim() === '') missing.push(`name.${language}`);
    values.layers.forEach((layer, index) => {
      if (layer.name[language].trim() === '') {
        missing.push(`layers.${index}.name.${language}`);
      }
    });
  }
  if (missing.length > 0) {
    throw new ApiRequestError(422, {
      error: { code: 'TRANSLATION_MISSING', params: { fields: missing } },
    });
  }
}
