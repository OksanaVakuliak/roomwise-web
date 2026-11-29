import type { FormulaError } from '@roomwise/calc-engine';

export type TextRange = { start: number; end: number };

export type Segment = {
  text: string;
  start: number;
  error: boolean;
  flash: boolean;
};

const BEFORE_GLUE = /[\w.)+\-*/%^<>=!&|,?:]/;
const AFTER_GLUE = /[\w.(]/;
const OPERATOR_START = /^[-+*/%^)<>=!&|,?:]/;

export function spaceInsertion(
  value: string,
  start: number,
  end: number,
  token: string,
) {
  const before = value[start - 1] ?? '';
  const after = value[end] ?? '';
  const lead =
    BEFORE_GLUE.test(before) && !OPERATOR_START.test(token) ? ' ' : '';
  const trail = AFTER_GLUE.test(after) ? ' ' : '';
  return { lead, trail };
}

export function errorRanges(
  errors: readonly FormulaError[],
  length: number,
): TextRange[] {
  return errors.map(({ position, length: span }) => {
    const start = Math.min(Math.max(0, position), length);
    return { start, end: Math.min(length, start + Math.max(1, span)) };
  });
}

export function buildSegments(
  value: string,
  errors: readonly TextRange[],
  flash: TextRange | null,
): Segment[] {
  const cuts = new Set([0, value.length]);
  for (const range of errors) {
    cuts.add(range.start);
    cuts.add(range.end);
  }
  if (flash) {
    cuts.add(Math.min(flash.start, value.length));
    cuts.add(Math.min(flash.end, value.length));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: Segment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    segments.push({
      text: value.slice(start, end),
      start,
      error: errors.some((range) => range.start <= start && end <= range.end),
      flash: flash !== null && flash.start <= start && end <= flash.end,
    });
  }
  return segments;
}
