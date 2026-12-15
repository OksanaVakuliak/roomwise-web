import type { components } from '@/generated/api';
import { adminIds, makeStamp } from './ids';

type Schemas = components['schemas'];

export type AdminLayerTemplate = Schemas['LayerTemplateAdminDto_Output'];
export type AdminLayerTemplatesResponse =
  Schemas['LayerTemplateAdminListResponseDto_Output'];
export type AdminCompatibilityRule =
  Schemas['CompatibilityRuleAdminDto_Output'];
export type AdminCompatibilityRulesResponse =
  Schemas['CompatibilityRuleAdminListResponseDto_Output'];

export function makeAdminLayerTemplate(
  overrides: Partial<AdminLayerTemplate> = {},
): AdminLayerTemplate {
  return {
    id: adminIds.layerTemplates.floor,
    surface: 'FLOOR',
    categoryId: adminIds.categories.flooring,
    materialTypeId: adminIds.materialTypes.laminate,
    name: { en: 'Laminate floor', uk: 'Ламінована підлога' },
    layers: [
      {
        key: 'finish',
        name: { en: 'Laminate', uk: 'Ламінат' },
        hatch: 'wood',
        binding: { kind: 'FINISH' },
        existingFrom: [],
        role: 'LAYER',
      },
      {
        key: 'underlay',
        name: { en: 'Underlay', uk: 'Підкладка' },
        hatch: 'membrane',
        thicknessMm: 2,
        binding: { kind: 'ACCESSORY', coefficientKey: 'laminate_underlay' },
        existingFrom: [],
        role: 'LAYER',
      },
      {
        key: 'heating_cable',
        name: { en: 'Heating cable', uk: 'Гріючий кабель' },
        hatch: 'cable',
        thicknessMm: 4,
        binding: { kind: 'OPTION', optionId: adminIds.options.heatedFloor },
        existingFrom: [],
        when: { heatedFloor: true },
        role: 'INSERT',
      },
      {
        key: 'screed',
        name: { en: 'Screed', uk: 'Стяжка' },
        hatch: 'screed',
        thicknessMm: 50,
        binding: { kind: 'PREP', ruleId: adminIds.rules.categoryLaminate },
        existingFrom: ['PRE_FINISH', 'LIVED_IN'],
        role: 'LAYER',
      },
      {
        key: 'slab',
        name: { en: 'Concrete slab', uk: 'Плита перекриття' },
        hatch: 'concrete',
        thicknessMm: 200,
        binding: { kind: 'NONE' },
        existingFrom: ['ROUGH', 'PRE_FINISH', 'LIVED_IN'],
        role: 'LAYER',
      },
    ],
    status: 'PUBLISHED',
    ...makeStamp(),
    ...overrides,
  };
}

export function makeAdminWallsTemplate(
  overrides: Partial<AdminLayerTemplate> = {},
): AdminLayerTemplate {
  return makeAdminLayerTemplate({
    id: adminIds.layerTemplates.walls,
    surface: 'WALLS',
    categoryId: adminIds.categories.wallFinish,
    materialTypeId: null,
    name: { en: 'Walls', uk: 'Стіни' },
    layers: [
      {
        key: 'finish',
        name: { en: 'Wall covering', uk: 'Покриття стін' },
        hatch: 'paint',
        binding: { kind: 'FINISH' },
        existingFrom: [],
        role: 'LAYER',
      },
      {
        key: 'wall',
        name: { en: 'Brick wall', uk: 'Цегляна стіна' },
        hatch: 'brick',
        thicknessMm: 120,
        binding: { kind: 'NONE' },
        existingFrom: ['ROUGH', 'PRE_FINISH', 'LIVED_IN'],
        role: 'LAYER',
      },
    ],
    ...overrides,
  });
}

export function makeAdminDraftTemplate(
  overrides: Partial<AdminLayerTemplate> = {},
): AdminLayerTemplate {
  return makeAdminLayerTemplate({
    id: adminIds.layerTemplates.draftCeiling,
    surface: 'CEILING',
    categoryId: adminIds.categories.ceilingFinish,
    materialTypeId: null,
    name: { en: 'Ceiling', uk: 'Стеля' },
    layers: [
      {
        key: 'finish',
        name: { en: 'Ceiling paint', uk: 'Фарба для стелі' },
        hatch: 'paint',
        binding: { kind: 'FINISH' },
        existingFrom: [],
        role: 'LAYER',
      },
      {
        key: 'slab',
        name: { en: 'Concrete slab', uk: 'Плита перекриття' },
        hatch: 'concrete',
        thicknessMm: 200,
        binding: { kind: 'NONE' },
        existingFrom: ['ROUGH', 'PRE_FINISH', 'LIVED_IN'],
        role: 'LAYER',
      },
    ],
    status: 'DRAFT',
    ...overrides,
  });
}

export function makeAdminLayerTemplates(): AdminLayerTemplatesResponse {
  return {
    items: [
      makeAdminLayerTemplate(),
      makeAdminWallsTemplate(),
      makeAdminDraftTemplate(),
    ],
  };
}

export function makeAdminCompatibilityRule(
  overrides: Partial<AdminCompatibilityRule> = {},
): AdminCompatibilityRule {
  return {
    id: adminIds.compatibilityRules.heatedFloor,
    key: 'heated-floor-covering',
    severity: 'PROBLEM',
    subject: {
      surface: 'FLOOR',
      categoryId: adminIds.categories.flooring,
      materialTypeId: adminIds.materialTypes.laminate,
    },
    context: { heatedFloor: true, layerKeys: ['heating_cable'] },
    requires: { attribute: 'heatedFloorCompatible', equals: true },
    message: {
      uk: {
        title: 'Покриття не для теплої підлоги',
        text: 'Це покриття не розраховане на нагрів і може деформуватися над кабелем.',
        suggestion: 'Оберіть покриття, придатне для теплої підлоги.',
      },
      en: {
        title: 'Covering is not for heated floors',
        text: 'This covering is not rated for heating and may warp above the cable.',
        suggestion: 'Choose a covering suitable for heated floors.',
      },
    },
    tag: {
      ok: { en: 'Heated floor ready', uk: 'Можна над кабелем' },
      bad: { en: 'Not for heated floor', uk: 'Не над кабелем' },
    },
    sortOrder: 0,
    enabled: true,
    ...makeStamp(),
    ...overrides,
  };
}

export function makeAdminCompatibilityRules(): AdminCompatibilityRulesResponse {
  return {
    items: [
      makeAdminCompatibilityRule(),
      makeAdminCompatibilityRule({
        id: adminIds.compatibilityRules.tileOnDrywall,
        key: 'tile-on-drywall-mesh',
        severity: 'HINT',
        subject: {
          surface: 'WALLS',
          materialTypeId: adminIds.materialTypes.tile,
        },
        context: { surfaceLayerKeys: ['drywall'] },
        requires: { attribute: 'maxWeightKgSqm', max: 25 },
        message: {
          uk: {
            title: 'Плитка на гіпсокартоні',
            text: 'Важка плитка на гіпсокартоні потребує армувальної сітки.',
            suggestion: 'Додайте армувальну сітку або оберіть легшу плитку.',
          },
          en: {
            title: 'Tile on drywall',
            text: 'Heavy tile on drywall needs a reinforcing mesh.',
            suggestion: 'Add a reinforcing mesh or pick a lighter tile.',
          },
        },
        tag: {
          ok: { en: 'Light enough', uk: 'Достатньо легка' },
          bad: { en: 'Needs mesh', uk: 'Потрібна сітка' },
        },
        sortOrder: 1,
      }),
      makeAdminCompatibilityRule({
        id: adminIds.compatibilityRules.wetRoom,
        key: 'wet-room-covering',
        subject: { surface: 'FLOOR', categoryId: adminIds.categories.flooring },
        context: { roomTypeCodes: ['BATHROOM'] },
        requires: { attribute: 'moistureResistant', equals: true },
        message: {
          uk: {
            title: 'Покриття боїться вологи',
            text: 'У ванній кімнаті покриття має бути вологостійким.',
            suggestion: 'Оберіть вологостійке покриття.',
          },
          en: {
            title: 'Covering is not moisture resistant',
            text: 'A bathroom covering must be moisture resistant.',
            suggestion: 'Choose a moisture resistant covering.',
          },
        },
        tag: {
          ok: { en: 'Moisture resistant', uk: 'Вологостійке' },
          bad: { en: 'Fears moisture', uk: 'Боїться вологи' },
        },
        sortOrder: 2,
        enabled: false,
      }),
    ],
  };
}
