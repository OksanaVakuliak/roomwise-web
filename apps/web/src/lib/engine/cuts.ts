import {
  type Cuts,
  cuts as computeCuts,
  type EstimateLine,
} from '@roomwise/calc-engine';
import { partKopecks } from './part-kopecks';
import { type RunEstimateInput, runEstimate } from './run-estimate';

export type CutLayerData =
  Cuts['rooms'][number]['constructions'][number]['layers'][number];

const cache = new WeakMap<object, Cuts>();

export function runCuts(input: RunEstimateInput): Cuts | null {
  const { configuration, estimate } = runEstimate(input);
  if (configuration === null || estimate === null) {
    return null;
  }
  const cached = cache.get(estimate);
  if (cached) {
    return cached;
  }
  const result = computeCuts(configuration, input.pricing, estimate);
  cache.set(estimate, result);
  return result;
}

function sourceKopecks(
  source: CutLayerData['sources'][number],
  lines: ReadonlyMap<string, EstimateLine>,
  rate: string | null,
): number | null {
  const line = lines.get(source.lineId);
  if (!line) {
    return null;
  }
  if (source.component === undefined) {
    return line.amountUahKopecks;
  }
  const parts = line.components ?? [];
  const kopecks = partKopecks(
    parts.map((part) => part.amountCents),
    line.amountUahKopecks,
    rate,
  );
  let total = 0;
  for (const [index, part] of parts.entries()) {
    if (part.kind !== source.component) {
      continue;
    }
    const value = kopecks[index];
    if (value == null) {
      return null;
    }
    total += value;
  }
  return total;
}

export function layerKopecks(
  layer: CutLayerData,
  lines: ReadonlyMap<string, EstimateLine>,
  rate: string | null,
): number | null {
  if (layer.sources.length === 0) {
    return layer.amountCents === 0 ? 0 : null;
  }
  return layer.sources.reduce<number | null>((sum, source) => {
    const part = sourceKopecks(source, lines, rate);
    return sum === null || part === null ? null : sum + part;
  }, 0);
}
