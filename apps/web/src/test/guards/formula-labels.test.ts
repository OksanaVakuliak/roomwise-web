import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  FORMULA_FUNCTION_TABLE,
  FORMULA_VARIABLES,
} from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';

const webRoot = resolve(import.meta.dirname, '../../..');
const LOCALES = ['en', 'uk'] as const;

type Entry = { label?: unknown; hint?: unknown };
type FormulaMessages = {
  vars: Record<string, Entry>;
  functions: Record<string, Entry>;
};

function formulaMessages(locale: string): FormulaMessages {
  const catalog = JSON.parse(
    readFileSync(resolve(webRoot, 'messages', `${locale}.json`), 'utf8'),
  );
  return catalog.AdminFormula;
}

function missing(names: Iterable<string>, entries: Record<string, Entry>) {
  return [...names].filter((name) => {
    const entry = entries[name];
    return [entry?.label, entry?.hint].some(
      (text) => typeof text !== 'string' || text.trim() === '',
    );
  });
}

const variableNames = new Set(
  Object.values(FORMULA_VARIABLES).flatMap((variables) =>
    variables.map(({ name }) => name),
  ),
);

describe.each(LOCALES)('AdminFormula labels (%s)', (locale) => {
  const messages = formulaMessages(locale);

  it('labels and explains every formula variable of every level', () => {
    expect(missing(variableNames, messages.vars)).toEqual([]);
  });

  it('labels and explains every formula function', () => {
    expect(missing(FORMULA_FUNCTION_TABLE.keys(), messages.functions)).toEqual(
      [],
    );
  });

  it('labels the quantity variable of cost and labor formulas', () => {
    expect(missing(['quantity'], messages.vars)).toEqual([]);
  });
});
