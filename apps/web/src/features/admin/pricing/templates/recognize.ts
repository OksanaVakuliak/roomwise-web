import {
  evaluate,
  FORMULA_VARIABLES,
  type FormulaKind,
  type FormulaNode,
  parse,
  type RuleLevel,
  validateFormula,
} from '@roomwise/calc-engine';
import { buildFormulas } from './build';
import {
  type Addon,
  FINISH_LEVELS,
  type MaterialTemplate,
  PIECE_MEASURE,
  type RuleFormulas,
  type RuleTemplate,
  type Term,
} from './types';
import { allowedMeasures, isMaterialLevel, levelVariable } from './variables';

type Factor = { kind: 'var' | 'coef'; name: string };
type Mono = readonly Factor[];
type Poly = readonly Mono[];
type Value =
  | { k: 'poly'; poly: Poly }
  | { k: 'bool'; v: boolean }
  | { k: 'str'; v: string };

type Env = {
  finishLevel: string;
  flags: ReadonlyMap<string, boolean>;
  quantity: Poly | null;
};

type Parsed = {
  ast: FormulaNode;
  flags: Set<string>;
  coefs: Set<string>;
};

class Unsupported extends Error {}

const MAX_MONOS = 64;
const MAX_FLAGS = 4;
const SAMPLES_PER_CASE = 12;
const TOLERANCE = 1e-9;
const ARITHMETIC_AND_LOGIC = new Set(['||', '&&', '==', '!=', '+', '*']);

function fail(): never {
  throw new Unsupported();
}

function monoKey(mono: Mono): string {
  return mono
    .map((factor) => `${factor.kind}:${factor.name}`)
    .sort()
    .join(',');
}

function asPoly(value: Value): Poly {
  return value.k === 'poly' ? value.poly : fail();
}

function asBool(value: Value): boolean {
  return value.k === 'bool' ? value.v : fail();
}

function multiply(a: Poly, b: Poly): Poly {
  if (a.length * b.length > MAX_MONOS) {
    return fail();
  }
  return a.flatMap((left) => b.map((right) => [...left, ...right]));
}

function scan(level: RuleLevel, node: FormulaNode, into: Parsed): void {
  switch (node.type) {
    case 'Literal':
      return;
    case 'Identifier': {
      if (node.name === 'quantity' && isMaterialLevel(level)) {
        return;
      }
      const variable = levelVariable(level, node.name);
      if (!variable) {
        fail();
      }
      if (variable.kind === 'boolean') {
        into.flags.add(node.name);
      } else if (variable.kind === 'enum' && node.name !== 'finishLevel') {
        fail();
      }
      return;
    }
    case 'Member':
      if (node.object.type !== 'Identifier' || node.object.name !== 'coef') {
        fail();
      }
      into.coefs.add(node.property.name);
      return;
    case 'Call':
      return fail();
    case 'Unary':
      if (node.operator !== '!') {
        fail();
      }
      scan(level, node.argument, into);
      return;
    case 'Binary':
      if (!ARITHMETIC_AND_LOGIC.has(node.operator)) {
        fail();
      }
      scan(level, node.left, into);
      scan(level, node.right, into);
      return;
    case 'Conditional':
      scan(level, node.test, into);
      scan(level, node.consequent, into);
      scan(level, node.alternate, into);
  }
}

function analyze(level: RuleLevel, source: string): Parsed {
  const parsed = parse(source);
  if (!parsed.ok) {
    return fail();
  }
  const result: Parsed = {
    ast: parsed.ast,
    flags: new Set(),
    coefs: new Set(),
  };
  scan(level, parsed.ast, result);
  return result;
}

function evalNode(level: RuleLevel, node: FormulaNode, env: Env): Value {
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') {
        return { k: 'str', v: node.value };
      }
      if (typeof node.value === 'boolean') {
        return { k: 'bool', v: node.value };
      }
      if (node.value === 0) {
        return { k: 'poly', poly: [] };
      }
      if (node.value === 1) {
        return { k: 'poly', poly: [[]] };
      }
      return fail();
    case 'Identifier': {
      if (node.name === 'finishLevel') {
        return { k: 'str', v: env.finishLevel };
      }
      const flag = env.flags.get(node.name);
      if (flag !== undefined) {
        return { k: 'bool', v: flag };
      }
      if (node.name === 'quantity') {
        return env.quantity ? { k: 'poly', poly: env.quantity } : fail();
      }
      if (levelVariable(level, node.name)?.kind === 'number') {
        return { k: 'poly', poly: [[{ kind: 'var', name: node.name }]] };
      }
      return fail();
    }
    case 'Member':
      return {
        k: 'poly',
        poly: [[{ kind: 'coef', name: node.property.name }]],
      };
    case 'Unary':
      return { k: 'bool', v: !asBool(evalNode(level, node.argument, env)) };
    case 'Binary':
      return evalBinary(level, node, env);
    case 'Conditional':
      return asBool(evalNode(level, node.test, env))
        ? evalNode(level, node.consequent, env)
        : evalNode(level, node.alternate, env);
    default:
      return fail();
  }
}

function evalBinary(
  level: RuleLevel,
  node: Extract<FormulaNode, { type: 'Binary' }>,
  env: Env,
): Value {
  const left = evalNode(level, node.left, env);
  if (node.operator === '&&') {
    return asBool(left)
      ? { k: 'bool', v: asBool(evalNode(level, node.right, env)) }
      : { k: 'bool', v: false };
  }
  if (node.operator === '||') {
    return asBool(left)
      ? { k: 'bool', v: true }
      : { k: 'bool', v: asBool(evalNode(level, node.right, env)) };
  }
  const right = evalNode(level, node.right, env);
  if (node.operator === '+') {
    return { k: 'poly', poly: [...asPoly(left), ...asPoly(right)] };
  }
  if (node.operator === '*') {
    return { k: 'poly', poly: multiply(asPoly(left), asPoly(right)) };
  }
  if (left.k === 'poly' || right.k === 'poly' || left.k !== right.k) {
    return fail();
  }
  const same = left.v === right.v;
  return { k: 'bool', v: node.operator === '==' ? same : !same };
}

type Case = { levelIndex: number; mask: number; env: Env };

function buildCases(
  flagNames: readonly string[],
  finishLevels: readonly string[],
  quantity: Poly | null,
): Case[] {
  const cases: Case[] = [];
  for (const [levelIndex, finishLevel] of finishLevels.entries()) {
    for (let mask = 0; mask < 1 << flagNames.length; mask += 1) {
      const flags = new Map(
        flagNames.map((name, bit) => [name, (mask & (1 << bit)) !== 0]),
      );
      cases.push({
        levelIndex,
        mask,
        env: { finishLevel, flags, quantity },
      });
    }
  }
  return cases;
}

type MonoInfo = {
  measure: string;
  coefs: string[];
  first: number;
  present: Set<number>;
};

type Placement = { levels: number[]; flag: string | null };

function placementOf(
  info: MonoInfo,
  maskCount: number,
  flagNames: readonly string[],
): Placement {
  const has = (levelIndex: number, mask: number) =>
    info.present.has(levelIndex * maskCount + mask);
  const levelIndexes = FINISH_LEVELS.map((_, index) => index);
  const masks = Array.from({ length: maskCount }, (_, mask) => mask);

  const independent = levelIndexes.every((levelIndex) =>
    masks.every((mask) => has(levelIndex, mask) === has(levelIndex, 0)),
  );
  if (independent) {
    return {
      levels: levelIndexes.filter((levelIndex) => has(levelIndex, 0)),
      flag: null,
    };
  }
  for (const [bitIndex, flag] of flagNames.entries()) {
    const bit = 1 << bitIndex;
    const gated = levelIndexes.every((levelIndex) =>
      masks.every((mask) =>
        mask & bit
          ? has(levelIndex, mask) === has(levelIndex, bit)
          : !has(levelIndex, mask),
      ),
    );
    if (gated) {
      return {
        levels: levelIndexes.filter((levelIndex) => has(levelIndex, bit)),
        flag,
      };
    }
  }
  return fail();
}

function termsFromBucket(
  measure: string,
  entries: readonly MonoInfo[],
  placement: Placement,
): { term: Term; first: number }[] {
  const finishLevels = placement.levels.map((index) => FINISH_LEVELS[index]);
  const make = (
    coefficients: string[],
    factor: string | null,
    members: readonly MonoInfo[],
  ) => ({
    term: {
      measure,
      coefficients,
      factor,
      finishLevels,
      flag: placement.flag,
    },
    first: Math.min(...members.map((member) => member.first)),
  });

  const result: { term: Term; first: number }[] = [];
  const singles = entries.filter((entry) => entry.coefs.length === 1);
  if (singles.length > 0) {
    result.push(
      make(
        singles.map((entry) => entry.coefs[0]),
        null,
        singles,
      ),
    );
  }
  let pairs = entries.filter((entry) => entry.coefs.length === 2);
  while (pairs.length > 0) {
    const counts = new Map<string, number>();
    for (const pair of pairs) {
      for (const coef of new Set(pair.coefs)) {
        counts.set(coef, (counts.get(coef) ?? 0) + 1);
      }
    }
    let factor = pairs[0].coefs[0];
    for (const coef of pairs[0].coefs) {
      if ((counts.get(coef) ?? 0) >= (counts.get(factor) ?? 0)) {
        factor = coef;
      }
    }
    const members = pairs.filter((pair) => pair.coefs.includes(factor));
    result.push(
      make(
        members.map((member) => {
          const rest = [...member.coefs];
          rest.splice(rest.indexOf(factor), 1);
          return rest[0];
        }),
        factor,
        members,
      ),
    );
    pairs = pairs.filter((pair) => !pair.coefs.includes(factor));
  }
  return result;
}

function recognizeComposite(
  level: RuleLevel,
  costAst: FormulaNode,
  flagNames: readonly string[],
): RuleTemplate {
  const measures = new Set(allowedMeasures(level));
  const cases = buildCases(flagNames, FINISH_LEVELS, null);
  const maskCount = 1 << flagNames.length;
  const infos = new Map<string, MonoInfo>();

  for (const [caseIndex, current] of cases.entries()) {
    const poly = asPoly(evalNode(level, costAst, current.env));
    const seen = new Set<string>();
    for (const [position, mono] of poly.entries()) {
      const vars = mono.filter((factor) => factor.kind === 'var');
      const coefs = mono.filter((factor) => factor.kind === 'coef');
      if (
        vars.length !== 1 ||
        !measures.has(vars[0].name) ||
        coefs.length < 1 ||
        coefs.length > 2
      ) {
        fail();
      }
      const key = monoKey(mono);
      if (seen.has(key)) {
        fail();
      }
      seen.add(key);
      let info = infos.get(key);
      if (!info) {
        info = {
          measure: vars[0].name,
          coefs: coefs.map((factor) => factor.name),
          first: caseIndex * 1000 + position,
          present: new Set(),
        };
        infos.set(key, info);
      }
      info.present.add(caseIndex);
    }
  }

  const buckets = new Map<
    string,
    { measure: string; placement: Placement; entries: MonoInfo[] }
  >();
  for (const info of infos.values()) {
    const placement = placementOf(info, maskCount, flagNames);
    const bucketKey = `${info.measure}|${placement.levels.join(',')}|${placement.flag}`;
    const bucket = buckets.get(bucketKey) ?? {
      measure: info.measure,
      placement,
      entries: [],
    };
    bucket.entries.push(info);
    buckets.set(bucketKey, bucket);
  }

  const terms = [...buckets.values()]
    .flatMap((bucket) =>
      termsFromBucket(bucket.measure, bucket.entries, bucket.placement),
    )
    .sort((a, b) => a.first - b.first)
    .map((entry) => entry.term);
  return { kind: 'composite', terms };
}

function quantityShape(
  level: RuleLevel,
  quantity: Poly,
): { measure: string; waste: boolean } {
  const measures = new Set(allowedMeasures(level));
  if (quantity.length === 1 && quantity[0].length === 0) {
    return { measure: PIECE_MEASURE, waste: false };
  }
  const base = quantity[0]?.length === 1 ? quantity[0][0] : null;
  if (!base || base.kind !== 'var' || !measures.has(base.name)) {
    return fail();
  }
  if (quantity.length === 1) {
    return { measure: base.name, waste: false };
  }
  const wasteKey = monoKey([base, { kind: 'var', name: 'waste' }]);
  if (quantity.length === 2 && monoKey(quantity[1]) === wasteKey) {
    return { measure: base.name, waste: true };
  }
  return fail();
}

function costAddons(cost: Poly, quantity: Poly): string[] {
  const counts = new Map<string, number>();
  for (const mono of cost) {
    const key = monoKey(mono);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const take = (mono: Mono) => {
    const key = monoKey(mono);
    const count = counts.get(key) ?? 0;
    if (count === 0) {
      fail();
    }
    counts.set(key, count - 1);
  };
  for (const part of quantity) {
    take([...part, { kind: 'var', name: 'price' }]);
  }
  const quantityKeys = new Set(quantity.map(monoKey));
  const addons: string[] = [];
  for (const mono of cost) {
    if ((counts.get(monoKey(mono)) ?? 0) === 0) {
      continue;
    }
    const coefs = mono.filter((factor) => factor.kind === 'coef');
    if (coefs.length !== 1) {
      fail();
    }
    const rest = mono.filter((factor) => factor !== coefs[0]);
    if (!quantityKeys.has(monoKey(rest)) || addons.includes(coefs[0].name)) {
      fail();
    }
    for (const part of quantity) {
      take([...part, coefs[0]]);
    }
    addons.push(coefs[0].name);
  }
  return addons;
}

function mergeAddons(
  flagNames: readonly string[],
  lists: readonly string[][],
): Addon[] {
  const base = lists[0];
  const replaced = new Map<string, { flag: string; whenTrue: string }>();
  for (const [bitIndex, flag] of flagNames.entries()) {
    const flipped = lists[1 << bitIndex];
    const removed = base.filter((key) => !flipped.includes(key));
    const added = flipped.filter((key) => !base.includes(key));
    if (removed.length !== added.length) {
      fail();
    }
    for (const [index, key] of removed.entries()) {
      if (replaced.has(key)) {
        fail();
      }
      replaced.set(key, { flag, whenTrue: added[index] });
    }
  }
  return base.map((key): Addon => {
    const swap = replaced.get(key);
    return swap
      ? {
          kind: 'flag',
          flag: swap.flag,
          whenTrue: swap.whenTrue,
          whenFalse: key,
        }
      : { kind: 'coef', key };
  });
}

function laborKey(labor: Poly, shape: { measure: string }): string {
  if (labor.length !== 1) {
    return fail();
  }
  const vars = labor[0].filter((factor) => factor.kind === 'var');
  const coefs = labor[0].filter((factor) => factor.kind === 'coef');
  const piece = shape.measure === PIECE_MEASURE;
  const baseMatches = piece
    ? vars.length === 0
    : vars.length === 1 && vars[0].name === shape.measure;
  if (!baseMatches || coefs.length !== 1) {
    return fail();
  }
  return coefs[0].name;
}

function recognizeMaterial(
  level: RuleLevel,
  parsed: { quantity: Parsed; cost: Parsed; labor: Parsed | null },
  flagNames: readonly string[],
): MaterialTemplate {
  const base: Env = {
    finishLevel: FINISH_LEVELS[0],
    flags: new Map(flagNames.map((name) => [name, false])),
    quantity: null,
  };
  const quantity = asPoly(evalNode(level, parsed.quantity.ast, base));
  const shape = quantityShape(level, quantity);
  const cases = buildCases(flagNames, FINISH_LEVELS.slice(0, 1), quantity);
  const lists = cases.map((current) =>
    costAddons(asPoly(evalNode(level, parsed.cost.ast, current.env)), quantity),
  );
  const labor = parsed.labor
    ? laborKey(asPoly(evalNode(level, parsed.labor.ast, cases[0].env)), shape)
    : null;
  return {
    kind: 'material',
    measure: shape.measure,
    waste: shape.waste,
    addons: mergeAddons(flagNames, lists),
    labor,
  };
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleRange(name: string): [number, number] {
  if (name === 'price') {
    return [1, 200];
  }
  if (name === 'waste') {
    return [0, 0.3];
  }
  return [0.5, 50];
}

type Computed = { quantity: number | null; cost: number; labor: number | null };

function compute(
  asts: {
    quantity: FormulaNode | null;
    cost: FormulaNode;
    labor: FormulaNode | null;
  },
  variables: Record<string, number | boolean | string>,
  coefficients: Record<string, number>,
): Computed | null {
  const run = (ast: FormulaNode, extra: Record<string, number>) => {
    const result = evaluate(ast, {
      variables: { ...variables, ...extra },
      coefficients,
    });
    return result.ok && typeof result.value === 'number' ? result.value : null;
  };
  let quantity: number | null = null;
  const extra: Record<string, number> = {};
  if (asts.quantity) {
    quantity = run(asts.quantity, {});
    if (quantity === null) {
      return null;
    }
    extra.quantity = quantity;
  }
  const cost = run(asts.cost, extra);
  if (cost === null) {
    return null;
  }
  let labor: number | null = null;
  if (asts.labor) {
    labor = run(asts.labor, extra);
    if (labor === null) {
      return null;
    }
  }
  return { quantity, cost, labor };
}

function close(a: number | null, b: number | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return (
    a === b || Math.abs(a - b) <= TOLERANCE * Math.max(Math.abs(a), Math.abs(b))
  );
}

function equivalent(
  level: RuleLevel,
  original: Record<'quantity' | 'cost' | 'labor', Parsed | null>,
  rebuilt: RuleFormulas,
): boolean {
  const next = {
    quantity:
      rebuilt.quantityFormula === null
        ? null
        : analyze(level, rebuilt.quantityFormula),
    cost: analyze(level, rebuilt.costFormula),
    labor:
      rebuilt.laborFormula === null
        ? null
        : analyze(level, rebuilt.laborFormula),
  };
  if (
    (original.quantity === null) !== (next.quantity === null) ||
    (original.labor === null) !== (next.labor === null)
  ) {
    return false;
  }
  const all = [...Object.values(original), ...Object.values(next)].filter(
    (entry): entry is Parsed => entry !== null,
  );
  const flagNames = [
    ...new Set(all.flatMap((entry) => [...entry.flags])),
  ].sort();
  const coefKeys = [
    ...new Set(all.flatMap((entry) => [...entry.coefs])),
  ].sort();
  if (flagNames.length > MAX_FLAGS) {
    return false;
  }
  const asts = (source: typeof original) => ({
    quantity: source.quantity?.ast ?? null,
    cost: (source.cost as Parsed).ast,
    labor: source.labor?.ast ?? null,
  });
  const originalAsts = asts(original);
  const rebuiltAsts = asts(next);
  const random = mulberry32(0x9e3779b9);

  for (const finishLevel of FINISH_LEVELS) {
    for (let mask = 0; mask < 1 << flagNames.length; mask += 1) {
      for (let sample = 0; sample < SAMPLES_PER_CASE; sample += 1) {
        const variables: Record<string, number | boolean | string> = {};
        for (const variable of FORMULA_VARIABLES[level]) {
          if (variable.kind === 'number') {
            const [low, high] = sampleRange(variable.name);
            variables[variable.name] = low + random() * (high - low);
          } else if (variable.kind === 'boolean') {
            const bit = flagNames.indexOf(variable.name);
            variables[variable.name] = bit >= 0 && (mask & (1 << bit)) !== 0;
          } else {
            variables[variable.name] =
              variable.name === 'finishLevel'
                ? finishLevel
                : (variable.values?.[0] ?? '');
          }
        }
        const coefficients: Record<string, number> = {};
        for (const key of coefKeys) {
          coefficients[key] = 0.1 + random() * 99.9;
        }
        const a = compute(originalAsts, variables, coefficients);
        const b = compute(rebuiltAsts, variables, coefficients);
        if (
          !a ||
          !b ||
          !close(a.quantity, b.quantity) ||
          !close(a.cost, b.cost) ||
          !close(a.labor, b.labor)
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

function validateSource(
  level: RuleLevel,
  kind: FormulaKind,
  source: string,
  parsed: Parsed,
): void {
  const result = validateFormula({
    level,
    kind,
    source,
    coefficientKeys: [...parsed.coefs],
  });
  if (!result.valid) {
    fail();
  }
}

function recognize(
  level: RuleLevel,
  formulas: RuleFormulas,
): {
  template: RuleTemplate;
  parsed: Record<'quantity' | 'cost' | 'labor', Parsed | null>;
} {
  const material = isMaterialLevel(level);
  if (material !== (formulas.quantityFormula !== null)) {
    return fail();
  }
  if (!material && formulas.laborFormula !== null) {
    return fail();
  }
  const cost = analyze(level, formulas.costFormula);
  validateSource(level, 'cost', formulas.costFormula, cost);
  const quantity =
    formulas.quantityFormula === null
      ? null
      : analyze(level, formulas.quantityFormula);
  if (quantity && formulas.quantityFormula !== null) {
    validateSource(level, 'quantity', formulas.quantityFormula, quantity);
  }
  const labor =
    formulas.laborFormula === null
      ? null
      : analyze(level, formulas.laborFormula);
  if (labor && formulas.laborFormula !== null) {
    validateSource(level, 'labor', formulas.laborFormula, labor);
  }
  const flagNames = [
    ...new Set(
      [quantity, cost, labor].flatMap((entry) =>
        entry ? [...entry.flags] : [],
      ),
    ),
  ].sort();
  if (flagNames.length > MAX_FLAGS) {
    return fail();
  }
  const parsed = { quantity, cost, labor };
  if (!material) {
    return { template: recognizeComposite(level, cost.ast, flagNames), parsed };
  }
  if (!quantity) {
    return fail();
  }
  return {
    template: recognizeMaterial(level, { quantity, cost, labor }, flagNames),
    parsed,
  };
}

export function recognizeTemplate(
  level: RuleLevel,
  formulas: RuleFormulas,
): RuleTemplate | null {
  try {
    const { template, parsed } = recognize(level, formulas);
    const rebuilt = buildFormulas(level, template);
    return equivalent(level, parsed, rebuilt) ? template : null;
  } catch (error) {
    if (error instanceof Unsupported) {
      return null;
    }
    throw error;
  }
}
