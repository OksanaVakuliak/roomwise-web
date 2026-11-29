import type { RuleSample } from '@roomwise/calc-engine';
import { useCallback, useEffect, useState } from 'react';

export type PreviewSample = {
  lengthM: number;
  widthM: number;
  heightM: number;
  priceUsd: number;
  wastePercent: number;
  surfaceArea: number;
  totalAreaSqm: number;
};

export const DEFAULT_PREVIEW_SAMPLE: PreviewSample = {
  lengthM: 4,
  widthM: 3.5,
  heightM: 2.7,
  priceUsd: 25,
  wastePercent: 10,
  surfaceArea: 14,
  totalAreaSqm: 14,
};

export const PREVIEW_SAMPLE_STORAGE_KEY = 'roomwise.admin.formula-sample';

export function toRuleSample(sample: PreviewSample): RuleSample {
  const floorArea = sample.lengthM * sample.widthM;
  const perimeter = 2 * (sample.lengthM + sample.widthM);
  return {
    room: {
      roomTypeCode: 'LIVING_ROOM',
      lengthM: sample.lengthM,
      widthM: sample.widthM,
      heightM: sample.heightM,
      heatedFloor: false,
    },
    product: {
      priceCents: Math.round(sample.priceUsd * 100),
      unit: 'SQM',
      wastePercent: sample.wastePercent,
    },
    surfaceArea: sample.surfaceArea,
    object: {
      scope: 'FULL',
      totalAreaSqm: sample.totalAreaSqm,
      balconyAreaSqm: 0,
      balconyTiles: false,
      finishLevel: 'ROUGH',
      roomsCount: 1,
      bathroomsCount: 1,
      roomsFloorArea: floorArea,
      roomsWallArea: perimeter * sample.heightM,
      roomsPerimeter: perimeter,
      wetRoomsCount: 0,
    },
  };
}

function readSample(): PreviewSample | null {
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_SAMPLE_STORAGE_KEY);
    if (raw === null) return null;
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null) return null;
    const entries = Object.keys(DEFAULT_PREVIEW_SAMPLE).map((key) => [
      key,
      (stored as Record<string, unknown>)[key],
    ]);
    const valid = entries.every(
      ([, value]) =>
        typeof value === 'number' && Number.isFinite(value) && value >= 0,
    );
    return valid ? (Object.fromEntries(entries) as PreviewSample) : null;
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
