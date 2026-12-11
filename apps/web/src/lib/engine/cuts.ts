import {
  type Cuts,
  cuts as computeCuts,
  convertCentsToKopecks,
  type EstimateLine,
} from '@roomwise/calc-engine';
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

function fallbackKopecks(cents: number, rate: string | null): number | null {
  return rate === null ? null : convertCentsToKopecks(cents, rate);
}

function shareKopecks(cents: readonly number[], target: number): number[] {
  const total = cents.reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return cents.map(() => 0);
  }
  const big = BigInt(target);
  const sum = BigInt(total);
  const exact = cents.map((value) => (BigInt(value) * big) % sum);
  const result = cents.map((value) => Number((BigInt(value) * big) / sum));
  let rest = target - result.reduce((acc, value) => acc + value, 0);
  const order = exact
    .map((remainder, index) => ({ remainder, index }))
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.index - b.index
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  for (const { index } of order) {
    if (rest <= 0) {
      break;
    }
    result[index] = (result[index] ?? 0) + 1;
    rest -= 1;
  }
  return result;
}

export function cutsKopecks(
  cuts: Cuts,
  lines: ReadonlyMap<string, EstimateLine>,
  rate: string | null,
): Map<CutLayerData, number | null> {
  const result = new Map<CutLayerData, number | null>();
  const groups = new Map<string, CutLayerData[]>();
  for (const room of cuts.rooms) {
    for (const construction of room.constructions) {
      for (const layer of construction.layers) {
        const lineId = layer.sources[0]?.lineId;
        if (layer.amountCents === null) {
          result.set(layer, null);
        } else if (lineId === undefined) {
          result.set(layer, fallbackKopecks(layer.amountCents, rate));
        } else {
          groups.set(lineId, [...(groups.get(lineId) ?? []), layer]);
        }
      }
    }
  }
  for (const [lineId, layers] of groups) {
    const cents = layers.map((layer) => layer.amountCents ?? 0);
    const line = lines.get(lineId);
    if (!line || line.amountUahKopecks === null) {
      layers.forEach((layer, index) =>
        result.set(layer, fallbackKopecks(cents[index] ?? 0, rate)),
      );
      continue;
    }
    const groupCents = cents.reduce((sum, value) => sum + value, 0);
    const target =
      line.amountCents === 0
        ? 0
        : groupCents === line.amountCents
          ? line.amountUahKopecks
          : Number(
              (BigInt(groupCents) * BigInt(line.amountUahKopecks) * 2n +
                BigInt(line.amountCents)) /
                (BigInt(line.amountCents) * 2n),
            );
    const shares = shareKopecks(cents, target);
    layers.forEach((layer, index) => result.set(layer, shares[index] ?? 0));
  }
  return result;
}
