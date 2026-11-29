import type { components } from '@/generated/api';

type Schemas = components['schemas'];

export type PreviewRuleBody = Schemas['PreviewRuleDto'];
export type RulePreviewResponse = Schemas['RulePreviewDto_Output'];

export type RulePreviewCase = {
  body: PreviewRuleBody;
  response: RulePreviewResponse;
};

const sample: PreviewRuleBody['sample'] = {
  room: {
    roomTypeCode: 'LIVING_ROOM',
    lengthM: 4,
    widthM: 3.5,
    heightM: 2.7,
    heatedFloor: false,
  },
  product: { priceCents: 2500, unit: 'SQM', wastePercent: 10 },
  surfaceArea: 14,
  object: {
    scope: 'FULL',
    totalAreaSqm: 14,
    balconyAreaSqm: 0,
    balconyTiles: false,
    finishLevel: 'ROUGH',
    roomsCount: 1,
    bathroomsCount: 1,
    roomsFloorArea: 14,
    roomsWallArea: 40.5,
    roomsPerimeter: 15,
    wetRoomsCount: 0,
  },
};

export function makeRulePreviewCases(): RulePreviewCase[] {
  return [
    {
      body: {
        level: 'OBJECT',
        quantityFormula: null,
        costFormula: 'totalArea * coef.PUTTY_LAYERS * 12',
        laborFormula: null,
        sample,
      },
      response: {
        quantity: null,
        amountCents: 33600,
        laborCents: null,
        variables: { totalArea: 14 },
        coefficients: { PUTTY_LAYERS: 2 },
        error: null,
      },
    },
    {
      body: {
        level: 'CATEGORY',
        quantityFormula: 'floorArea * (1 + waste)',
        costFormula: 'quantity * price',
        laborFormula: 'quantity * coef.LABOR_PER_SQM',
        sample,
      },
      response: {
        quantity: 15.4,
        amountCents: 38500,
        laborCents: 19250,
        variables: {
          floorArea: 14,
          price: 25,
          waste: 0.1,
          quantity: 15.400000000000002,
        },
        coefficients: { LABOR_PER_SQM: 12.5 },
        error: null,
      },
    },
    {
      body: {
        level: 'MATERIAL_TYPE',
        quantityFormula: 'ceil(wallArea)',
        costFormula: 'quantity * price * coef.TILE_ADHESIVE_KG_PER_SQM',
        laborFormula: 'quantity * coef.LABOR_PER_SQM',
        sample,
      },
      response: {
        quantity: 41,
        amountCents: 461250,
        laborCents: 51250,
        variables: { wallArea: 40.5, price: 25, quantity: 41 },
        coefficients: { LABOR_PER_SQM: 12.5, TILE_ADHESIVE_KG_PER_SQM: 4.5 },
        error: null,
      },
    },
    {
      body: {
        level: 'SURFACE',
        quantityFormula: null,
        costFormula: 'surfaceArea * coef.PUTTY_LAYERS * 3',
        laborFormula: null,
        sample,
      },
      response: {
        quantity: null,
        amountCents: 8400,
        laborCents: null,
        variables: { surfaceArea: 14 },
        coefficients: { PUTTY_LAYERS: 2 },
        error: null,
      },
    },
  ];
}
