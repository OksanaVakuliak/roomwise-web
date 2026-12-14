export const FLOOR_MATERIALS = ['oak', 'walnut', 'ash', 'pine'] as const;

export type FloorMaterial = (typeof FLOOR_MATERIALS)[number];

export type WoodPalette = {
  tones: readonly [string, string, string, string];
  grain: string;
  joint: string;
  jointOpacity: number;
};

export const WOOD_PALETTES: Record<FloorMaterial, WoodPalette> = {
  oak: {
    tones: ['#C99A5B', '#D3A666', '#C0914F', '#CDA062'],
    grain: '#8A5F2C',
    joint: '#3a2410',
    jointOpacity: 0.32,
  },
  walnut: {
    tones: ['#6E4B33', '#7A543A', '#63422D', '#74503A'],
    grain: '#2e1c10',
    joint: '#1c0f07',
    jointOpacity: 0.55,
  },
  ash: {
    tones: ['#D8C7A6', '#E1D2B4', '#CFBE9B', '#DCCCAE'],
    grain: '#A8946A',
    joint: '#5a4a2c',
    jointOpacity: 0.28,
  },
  pine: {
    tones: ['#A7A39B', '#B1ADA5', '#9D9991', '#ABA79F'],
    grain: '#77736A',
    joint: '#2f2d29',
    jointOpacity: 0.3,
  },
};

export const TILE_TONES = ['#9AA0A3', '#A2A8AA', '#959B9E', '#9EA4A6'] as const;
export const TILE_GROUT = '#6A7074';
