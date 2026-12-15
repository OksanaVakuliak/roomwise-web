import type { PricingData } from '@roomwise/calc-engine';
import { makeEngineering, makePricingWithWallCuts } from '@/test/fixtures';

type Lang = 'en' | 'uk';

export const EMBED_UNIT_PRICE = 12;

export const utilityIds = {
  wiring: 'opt-replace-electrics',
  ventilation: 'opt-ventilation',
  embeds: 'opt-light-embeds',
} as const;

export const utilityNames = {
  ventilation: { en: 'Ventilation', uk: 'Вентиляція' },
  embeds: { en: 'Light embeds', uk: 'Закладні під світильники' },
} as const;

export const insertNames = {
  wiring: { en: 'Wiring', uk: 'Проводка' },
  duct: { en: 'Ventilation duct', uk: 'Вентиляційний канал' },
  embeds: { en: 'Light embeds', uk: 'Закладні під світильники' },
} as const;

const text = (en: string, uk: string) => ({ en, uk });

export function makePricingWithUtilities(): PricingData {
  const data = makePricingWithWallCuts();
  const insert = (
    key: string,
    name: { en: string; uk: string },
    hatch: 'cable' | 'air',
    optionId: string,
    thicknessMm: number,
  ) => ({
    key,
    name,
    hatch,
    thicknessMm,
    binding: { kind: 'OPTION' as const, optionId },
    existingFrom: [],
    when: { optionId },
    role: 'INSERT' as const,
  });
  return {
    ...data,
    coefficients: {
      ...data.coefficients,
      eng_ventilation_room: 70,
      mat_ventilation_room: 30,
      light_embed: EMBED_UNIT_PRICE,
    },
    options: [
      ...data.options,
      {
        id: utilityIds.ventilation,
        code: null,
        kind: 'ENGINEERING',
        priceCents: null,
        priceCoefficientKeys: ['eng_ventilation_room', 'mat_ventilation_room'],
        scopes: ['FULL', 'PARTIAL'],
        unit: 'ROOM',
        roomTypeCodes: [],
        minQuantity: null,
        maxQuantity: null,
        available: true,
      },
      {
        id: utilityIds.embeds,
        code: null,
        kind: 'ENGINEERING',
        priceCents: null,
        priceCoefficientKeys: ['light_embed'],
        scopes: ['FULL', 'PARTIAL'],
        unit: 'PIECE',
        roomTypeCodes: [],
        minQuantity: 1,
        maxQuantity: 20,
        available: true,
      },
    ],
    layerTemplates: (data.layerTemplates ?? []).map((template) => {
      if (template.id === 'lt-walls-cut') {
        return {
          ...template,
          layers: [
            ...template.layers.slice(0, -1),
            insert(
              'wiring',
              insertNames.wiring,
              'cable',
              utilityIds.wiring,
              20,
            ),
            ...template.layers.slice(-1),
          ],
        };
      }
      if (template.id === 'lt-ceiling-cut') {
        return {
          ...template,
          layers: [
            ...template.layers.slice(0, -1),
            insert('duct', insertNames.duct, 'air', utilityIds.ventilation, 30),
            insert(
              'embeds',
              insertNames.embeds,
              'cable',
              utilityIds.embeds,
              15,
            ),
            ...template.layers.slice(-1),
          ],
        };
      }
      return template;
    }),
  };
}

export function makeEngineeringWithUtilities(lang: Lang) {
  const data = makeEngineering();
  return {
    ...data,
    options: [
      ...data.options,
      {
        id: utilityIds.ventilation,
        code: null,
        kind: 'ENGINEERING' as const,
        name: utilityNames.ventilation[lang],
        description: text(
          'Ducts and a fan for the room.',
          'Канали й вентилятор для кімнати.',
        )[lang],
        image: null,
        priceCents: null,
        unit: 'ROOM' as const,
        perRoom: true,
        roomTypeCodes: [],
        minQuantity: null,
        maxQuantity: null,
        priceCoefficientKeys: ['eng_ventilation_room', 'mat_ventilation_room'],
        scopes: ['FULL', 'PARTIAL'] as ('FULL' | 'PARTIAL')[],
      },
      {
        id: utilityIds.embeds,
        code: null,
        kind: 'ENGINEERING' as const,
        name: utilityNames.embeds[lang],
        description: text(
          'Boxes for ceiling lights.',
          'Коробки під стельові світильники.',
        )[lang],
        image: null,
        priceCents: null,
        unit: 'PIECE' as const,
        perRoom: false,
        roomTypeCodes: [],
        minQuantity: 1,
        maxQuantity: 20,
        priceCoefficientKeys: ['light_embed'],
        scopes: ['FULL', 'PARTIAL'] as ('FULL' | 'PARTIAL')[],
      },
    ],
  };
}
