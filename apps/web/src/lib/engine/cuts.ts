import { type Cuts, cuts as computeCuts } from '@roomwise/calc-engine';
import { type RunEstimateInput, runEstimate } from './run-estimate';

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
