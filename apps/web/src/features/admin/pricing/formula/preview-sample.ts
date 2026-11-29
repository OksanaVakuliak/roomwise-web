import { FORMULA_VARIABLES, type RuleSample } from '@roomwise/calc-engine';
import { useCallback, useEffect, useState } from 'react';

type RoomSample = NonNullable<RuleSample['room']>;
type ProductSample = NonNullable<RuleSample['product']>;
type ObjectSample = RuleSample['object'];

export type PreviewSample = {
  roomTypeCode: RoomSample['roomTypeCode'];
  heatedFloor: boolean;
  unit: ProductSample['unit'];
  scope: ObjectSample['scope'];
  finishLevel: ObjectSample['finishLevel'];
  balconyTiles: boolean;
  puttyRequired: boolean;
  lengthM: number;
  widthM: number;
  heightM: number;
  priceUsd: number;
  wastePercent: number;
  surfaceArea: number;
  totalAreaSqm: number;
};

export const DEFAULT_PREVIEW_SAMPLE: PreviewSample = {
  roomTypeCode: 'LIVING_ROOM',
  heatedFloor: false,
  unit: 'SQM',
  scope: 'FULL',
  finishLevel: 'ROUGH',
  balconyTiles: false,
  puttyRequired: false,
  lengthM: 4,
  widthM: 3.5,
  heightM: 2.7,
  priceUsd: 25,
  wastePercent: 10,
  surfaceArea: 14,
  totalAreaSqm: 14,
};

export type EnumSampleKey = 'roomTypeCode' | 'unit' | 'scope' | 'finishLevel';
export type BooleanSampleKey = 'heatedFloor' | 'balconyTiles' | 'puttyRequired';

export const ENUM_SAMPLE_VARIABLES: Record<EnumSampleKey, string> = {
  roomTypeCode: 'roomType',
  unit: 'unit',
  scope: 'scope',
  finishLevel: 'finishLevel',
};

export const BOOLEAN_SAMPLE_VARIABLES: Record<BooleanSampleKey, string> = {
  heatedFloor: 'heatedFloor',
  balconyTiles: 'balconyTiles',
  puttyRequired: 'puttyRequired',
};

const ALL_VARIABLES = [
  ...FORMULA_VARIABLES.CATEGORY,
  ...FORMULA_VARIABLES.SURFACE,
];

export function enumValuesOf(key: EnumSampleKey): readonly string[] {
  const name = ENUM_SAMPLE_VARIABLES[key];
  return ALL_VARIABLES.find((variable) => variable.name === name)?.values ?? [];
}

export const PREVIEW_SAMPLE_STORAGE_KEY = 'roomwise.admin.formula-sample';

export function toRuleSample(sample: PreviewSample): RuleSample {
  const floorArea = sample.lengthM * sample.widthM;
  const perimeter = 2 * (sample.lengthM + sample.widthM);
  return {
    room: {
      roomTypeCode: sample.roomTypeCode,
      lengthM: sample.lengthM,
      widthM: sample.widthM,
      heightM: sample.heightM,
      heatedFloor: sample.heatedFloor,
    },
    product: {
      priceCents: Math.round(sample.priceUsd * 100),
      unit: sample.unit,
      wastePercent: sample.wastePercent,
    },
    surfaceArea: sample.surfaceArea,
    puttyRequired: sample.puttyRequired,
    object: {
      scope: sample.scope,
      totalAreaSqm: sample.totalAreaSqm,
      balconyAreaSqm: 0,
      balconyTiles: sample.balconyTiles,
      finishLevel: sample.finishLevel,
      roomsCount: 1,
      bathroomsCount: 1,
      roomsFloorArea: floorArea,
      roomsWallArea: perimeter * sample.heightM,
      roomsPerimeter: perimeter,
      wetRoomsCount: 0,
    },
  };
}

const NUMBER_KEYS = [
  'lengthM',
  'widthM',
  'heightM',
  'priceUsd',
  'wastePercent',
  'surfaceArea',
  'totalAreaSqm',
] as const;

function readSample(): PreviewSample | null {
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_SAMPLE_STORAGE_KEY);
    if (raw === null) return null;
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null) return null;
    const record = stored as Record<string, unknown>;
    const numbersValid = NUMBER_KEYS.every((key) => {
      const value = record[key];
      return typeof value === 'number' && Number.isFinite(value) && value >= 0;
    });
    if (!numbersValid) return null;
    const next: Record<string, unknown> = { ...DEFAULT_PREVIEW_SAMPLE };
    for (const key of NUMBER_KEYS) next[key] = record[key];
    for (const key of Object.keys(ENUM_SAMPLE_VARIABLES) as EnumSampleKey[]) {
      const value = record[key];
      if (typeof value === 'string' && enumValuesOf(key).includes(value))
        next[key] = value;
    }
    for (const key of Object.keys(
      BOOLEAN_SAMPLE_VARIABLES,
    ) as BooleanSampleKey[]) {
      if (typeof record[key] === 'boolean') next[key] = record[key];
    }
    return next as PreviewSample;
  } catch {
    return null;
  }
}

function writeSample(sample: PreviewSample) {
  try {
    window.sessionStorage.setItem(
      PREVIEW_SAMPLE_STORAGE_KEY,
      JSON.stringify(sample),
    );
  } catch {
    return;
  }
}

export function usePreviewSample() {
  const [sample, setSample] = useState(DEFAULT_PREVIEW_SAMPLE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = readSample();
    if (stored) setSample(stored);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) writeSample(sample);
  }, [hydrated, sample]);

  const update = useCallback(
    (patch: Partial<PreviewSample>) =>
      setSample((current) => ({ ...current, ...patch })),
    [],
  );
  const reset = useCallback(() => setSample(DEFAULT_PREVIEW_SAMPLE), []);

  return { sample, update, reset };
}
