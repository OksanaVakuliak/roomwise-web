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

function linkedLines(layers: readonly CutLayerData[]): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const next = parent.get(id) ?? id;
    if (next === id) {
      return id;
    }
    const root = find(next);
    parent.set(id, root);
    return root;
  };
  for (const layer of layers) {
    const [first, ...rest] = layer.sources.map((source) => source.lineId);
    if (first === undefined) {
      continue;
    }
    parent.set(find(first), find(first));
    for (const id of rest) {
      parent.set(find(id), find(first));
    }
  }
  return new Map([...parent.keys()].map((id) => [id, find(id)]));
}

function groupKopecks(
  lineIds: ReadonlySet<string>,
  lines: ReadonlyMap<string, EstimateLine>,
): { cents: number; kopecks: number } | null {
  let cents = 0;
  let kopecks = 0;
  for (const id of lineIds) {
    const line = lines.get(id);
    if (!line || line.amountUahKopecks === null) {
      return null;
    }
    cents += line.amountCents;
    kopecks += line.amountUahKopecks;
  }
  return { cents, kopecks };
}

export function cutsKopecks(
  cuts: Cuts,
  lines: ReadonlyMap<string, EstimateLine>,
  rate: string | null,
): Map<CutLayerData, number | null> {
  const result = new Map<CutLayerData, number | null>();
  const priced: CutLayerData[] = [];
  for (const room of cuts.rooms) {
    for (const construction of room.constructions) {
      for (const layer of construction.layers) {
        if (layer.amountCents === null) {
          result.set(layer, null);
        } else if (layer.sources.length === 0) {
          result.set(layer, fallbackKopecks(layer.amountCents, rate));
        } else {
          priced.push(layer);
        }
      }
    }
  }
  const roots = linkedLines(priced);
  const groups = new Map<
    string,
    { layers: CutLayerData[]; lineIds: Set<string> }
  >();
  for (const layer of priced) {
    const root = roots.get(layer.sources[0]?.lineId ?? '') ?? '';
    const group = groups.get(root) ?? {
      layers: [],
      lineIds: new Set<string>(),
    };
    group.layers.push(layer);
    for (const source of layer.sources) {
      group.lineIds.add(source.lineId);
    }
    groups.set(root, group);
  }
  for (const { layers, lineIds } of groups.values()) {
    const cents = layers.map((layer) => layer.amountCents ?? 0);
    const total = groupKopecks(lineIds, lines);
    const groupCents = cents.reduce((sum, value) => sum + value, 0);
    if (total === null || total.cents !== groupCents) {
      layers.forEach((layer, index) =>
        result.set(layer, fallbackKopecks(cents[index] ?? 0, rate)),
      );
      continue;
    }
    const shares = shareKopecks(cents, total.kopecks);
    layers.forEach((layer, index) => result.set(layer, shares[index] ?? 0));
  }
  return result;
}
