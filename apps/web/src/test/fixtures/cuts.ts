import {
  type Configuration,
  ConfigurationSchema,
  type Cuts,
  cuts,
  estimate,
  type PricingData,
} from '@roomwise/calc-engine';
import { categoryIds, productIds } from './catalog';
import { makePricingData } from './pricing-data';

export type CutsScenario = 'laminate' | 'heatedLaminate' | 'shares';

export const sharesIds = {
  category: 'cat-wallpaper',
  materialType: 'mt-wallpaper',
  product: 'p-wallpaper',
  rule: 'rule-wallpaper',
  template: 'lt-walls',
} as const;

export const cutsRoomIds = {
  living: 'cuts-living',
  kitchen: 'cuts-kitchen',
  shares: 'cuts-shares',
} as const;

function makeConfiguration(
  scenario: CutsScenario,
  finishLevel: Configuration['finishLevel'],
): Configuration {
  const room = {
    laminate: {
      clientId: cutsRoomIds.living,
      roomTypeCode: 'LIVING_ROOM',
      lengthM: 5,
      widthM: 4,
      heightM: 2.7,
      heatedFloor: false,
      selections: [
        { categoryId: categoryIds.floor, productId: productIds.laminate },
      ],
    },
    heatedLaminate: {
      clientId: cutsRoomIds.kitchen,
      roomTypeCode: 'KITCHEN',
      lengthM: 4,
      widthM: 3,
      heightM: 2.7,
      heatedFloor: true,
      selections: [
        { categoryId: categoryIds.floor, productId: productIds.laminate },
      ],
    },
    shares: {
      clientId: cutsRoomIds.shares,
      roomTypeCode: 'KITCHEN_LIVING',
      lengthM: 6,
      widthM: 4,
      heightM: 2.7,
      heatedFloor: false,
      selections: [
        {
          categoryId: categoryIds.walls,
          productId: productIds.paint,
          areaShare: 60,
        },
        {
          categoryId: sharesIds.category,
          productId: sharesIds.product,
          areaShare: 40,
        },
      ],
    },
  }[scenario];
  return ConfigurationSchema.parse({
    scope: 'FULL',
    finishLevel,
    totalAreaSqm: 62,
    balconyAreaSqm: 0,
    balconyTiles: false,
    rooms: [room],
    options:
      scenario === 'heatedLaminate'
        ? [{ optionId: 'opt-heated-floor', roomClientIds: [room.clientId] }]
        : [],
    currency: 'USD',
  });
}

function makeSharesData(): PricingData {
  const data = makePricingData();
  const wallsRule = data.rules.find((rule) => rule.id === 'rule-walls');
  const paint = data.products.find(
    (product) => product.id === productIds.paint,
  );
  if (!wallsRule || !paint) {
    throw new Error('Pricing data fixture lacks walls rule or paint product');
  }
  return {
    ...data,
    layerTemplates: [
      ...(data.layerTemplates ?? []),
      {
        id: sharesIds.template,
        surface: 'WALLS',
        categoryId: null,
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
      },
    ],
    categories: [
      ...data.categories,
      {
        id: sharesIds.category,
        wastePercent: 10,
        surface: 'WALLS',
        requiresPutty: false,
      },
    ],
    materialTypes: [
      ...data.materialTypes,
      { id: sharesIds.materialType, code: 'wallpaper', surfacePrep: 'NONE' },
    ],
    rules: [
      ...data.rules,
      {
        ...wallsRule,
        id: sharesIds.rule,
        categoryId: sharesIds.category,
        name: { en: 'Wallpaper', uk: 'Шпалери' },
      },
    ],
    products: [
      ...data.products,
      {
        ...paint,
        id: sharesIds.product,
        categoryId: sharesIds.category,
        materialTypeId: sharesIds.materialType,
        priceCents: 1200,
        thicknessMm: 1,
      },
    ],
  };
}

export function makeCutsConfiguration(
  scenario: CutsScenario = 'laminate',
  finishLevel: Configuration['finishLevel'] = 'PRE_FINISH',
): Configuration {
  return makeConfiguration(scenario, finishLevel);
}

export function makeCuts(
  scenario: CutsScenario = 'laminate',
  data: PricingData = scenario === 'shares'
    ? makeSharesData()
    : makePricingData(),
  finishLevel: Configuration['finishLevel'] = 'PRE_FINISH',
): Cuts {
  const configuration = makeConfiguration(scenario, finishLevel);
  return cuts(configuration, data, estimate(configuration, data));
}

export function makePricingWithWallCuts(): PricingData {
  const data = makePricingData();
  return {
    ...data,
    layerTemplates: [
      ...(data.layerTemplates ?? []),
      {
        id: 'lt-walls-cut',
        surface: 'WALLS',
        categoryId: categoryIds.walls,
        materialTypeId: null,
        name: { en: 'Walls', uk: 'Стіни' },
        layers: [
          {
            key: 'finish',
            name: { en: 'Wall paint', uk: 'Фарба для стін' },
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
      },
      {
        id: 'lt-ceiling-cut',
        surface: 'CEILING',
        categoryId: categoryIds.ceiling,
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
      },
    ],
  };
}
