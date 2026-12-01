import type { RuleLevel } from '@roomwise/calc-engine';

export interface SeedRule {
  name: string;
  level: RuleLevel;
  quantityFormula: string | null;
  costFormula: string;
  laborFormula: string | null;
}

export const SEED_RULES: readonly SeedRule[] = [
  {
    name: 'Floor covering',
    level: 'CATEGORY',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'floorArea * coef.labor_floor_covering',
  },
  {
    name: 'Wall paint',
    level: 'CATEGORY',
    quantityFormula: 'wallArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'wallArea * coef.labor_wall_paint',
  },
  {
    name: 'Wallpaper',
    level: 'CATEGORY',
    quantityFormula: 'wallArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'wallArea * coef.labor_wallpaper',
  },
  {
    name: 'Wall tile',
    level: 'CATEGORY',
    quantityFormula: 'wallArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'wallArea * coef.labor_wall_tile',
  },
  {
    name: 'Floor tile',
    level: 'CATEGORY',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'floorArea * coef.labor_floor_tile',
  },
  {
    name: 'Ceiling finish',
    level: 'CATEGORY',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'floorArea * coef.labor_ceiling_paint',
  },
  {
    name: 'Skirting boards',
    level: 'CATEGORY',
    quantityFormula: 'perimeter * (1 + waste)',
    costFormula: 'quantity * price',
    laborFormula: 'perimeter * coef.labor_skirting',
  },
  {
    name: 'Doors',
    level: 'CATEGORY',
    quantityFormula: '1',
    costFormula: 'quantity * price',
    laborFormula: 'quantity * coef.labor_door',
  },
  {
    name: 'Lighting fixtures',
    level: 'CATEGORY',
    quantityFormula: '1',
    costFormula: 'quantity * price',
    laborFormula: 'quantity * coef.labor_light',
  },
  {
    name: 'Plumbing fixtures',
    level: 'CATEGORY',
    quantityFormula: '1',
    costFormula: 'quantity * price',
    laborFormula: 'quantity * coef.labor_plumbing_fixture',
  },
  {
    name: 'Laminate with underlay',
    level: 'MATERIAL_TYPE',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula: 'quantity * (price + coef.laminate_underlay)',
    laborFormula: 'floorArea * coef.labor_laminate',
  },
  {
    name: 'Ceramic floor tile with glue',
    level: 'MATERIAL_TYPE',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula:
      'quantity * (price + (heatedFloor ? coef.tile_glue_heated : coef.tile_glue))',
    laborFormula: 'floorArea * coef.labor_floor_tile',
  },
  {
    name: 'Porcelain floor tile with glue',
    level: 'MATERIAL_TYPE',
    quantityFormula: 'floorArea * (1 + waste)',
    costFormula:
      'quantity * (price + (heatedFloor ? coef.tile_glue_heated : coef.tile_glue))',
    laborFormula: 'floorArea * coef.labor_floor_tile',
  },
  {
    name: 'Ceramic wall tile with glue',
    level: 'MATERIAL_TYPE',
    quantityFormula: 'wallArea * (1 + waste)',
    costFormula: 'quantity * (price + coef.tile_glue)',
    laborFormula: 'wallArea * coef.labor_wall_tile',
  },
  {
    name: 'Porcelain wall tile with glue',
    level: 'MATERIAL_TYPE',
    quantityFormula: 'wallArea * (1 + waste)',
    costFormula: 'quantity * (price + coef.tile_glue)',
    laborFormula: 'wallArea * coef.labor_wall_tile',
  },
  {
    name: 'Balcony tile',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      'balconyTiles ? balconyArea * (coef.balcony_tile + coef.labor_balcony_tile) : 0',
    laborFormula: null,
  },
  {
    name: 'Floor preparation',
    level: 'SURFACE',
    quantityFormula: null,
    costFormula:
      "surfaceArea * (finishLevel == 'ROUGH' ? coef.prep_screed + coef.mat_screed : finishLevel == 'LIVED_IN' ? coef.prep_floor_demolition + coef.mat_demolition_disposal : 0)",
    laborFormula: null,
  },
  {
    name: 'Wall preparation',
    level: 'SURFACE',
    quantityFormula: null,
    costFormula:
      "surfaceArea * (finishLevel == 'ROUGH' ? coef.prep_wall_plaster + coef.mat_wall_plaster : finishLevel == 'LIVED_IN' ? coef.prep_wall_stripping + coef.mat_stripping_disposal : 0) + puttyArea * (coef.prep_wall_putty + coef.mat_putty)",
    laborFormula: null,
  },
  {
    name: 'Ceiling preparation',
    level: 'SURFACE',
    quantityFormula: null,
    costFormula:
      "surfaceArea * (finishLevel == 'ROUGH' ? coef.prep_ceiling_plaster + coef.mat_ceiling_plaster + coef.prep_ceiling_putty + coef.mat_putty : finishLevel == 'LIVED_IN' ? coef.prep_ceiling_stripping + coef.mat_stripping_disposal + coef.prep_ceiling_putty + coef.mat_putty : coef.prep_ceiling_putty + coef.mat_putty)",
    laborFormula: null,
  },
  {
    name: 'Covering demolition',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "finishLevel == 'LIVED_IN' ? roomsFloorArea * (coef.prep_floor_demolition + coef.mat_demolition_disposal) + roomsWallArea * (coef.prep_wall_stripping + coef.mat_stripping_disposal) : 0",
    laborFormula: null,
  },
  {
    name: 'Screed',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "finishLevel == 'ROUGH' ? roomsFloorArea * (coef.prep_screed + coef.mat_screed) : 0",
    laborFormula: null,
  },
  {
    name: 'Wall plastering',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "roomsWallArea * (coef.prep_wall_plaster + coef.mat_wall_plaster) * (finishLevel == 'ROUGH' ? 1 : finishLevel == 'LIVED_IN' ? coef.lived_in_levelling_share : 0)",
    laborFormula: null,
  },
  {
    name: 'Ceiling plastering',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "finishLevel == 'ROUGH' ? roomsFloorArea * (coef.prep_ceiling_plaster + coef.mat_ceiling_plaster) : 0",
    laborFormula: null,
  },
  {
    name: 'Wall puttying',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula: 'roomsPuttyWallArea * (coef.prep_wall_putty + coef.mat_putty)',
    laborFormula: null,
  },
  {
    name: 'Ceiling puttying',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula: 'roomsFloorArea * (coef.prep_ceiling_putty + coef.mat_putty)',
    laborFormula: null,
  },
  {
    name: 'Wiring',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "finishLevel == 'PRE_FINISH' ? 0 : roomsFloorArea * (coef.eng_electrics_sqm + coef.mat_electrics_sqm)",
    laborFormula: null,
  },
  {
    name: 'Water supply and sewerage',
    level: 'OBJECT',
    quantityFormula: null,
    costFormula:
      "finishLevel == 'PRE_FINISH' ? 0 : wetRoomsCount * (coef.eng_plumbing_room + coef.mat_plumbing_room)",
    laborFormula: null,
  },
];
