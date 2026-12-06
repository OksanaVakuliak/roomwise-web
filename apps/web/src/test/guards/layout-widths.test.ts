import { readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WIDE_BREAKPOINT } from '@/lib/media';
import { VIEWPORTS } from '../viewports';

const SRC = resolve(import.meta.dirname, '../..');
const SMALLEST = Math.min(...VIEWPORTS);
const TABLET = 768;
const PICKER_STYLES = 'components/layout/StepLayout/StepLayout.module.css';
const ADMIN_SHELL_STYLES =
  'features/admin/shell/AdminShell/AdminShell.module.css';
const ADMIN_SIDEBAR_BREAKPOINT = 1024;
const ROOT_PX = 16;
const SCALING_FROM = 1440;
const PX_ALLOWLIST = new Set([
  '--breakpoint-phone-max',
  '--breakpoint-tablet-max',
  '--ui-scale',
]);
const WIDTH_PROPERTIES = new Set([
  'width',
  'min-width',
  'flex-basis',
  'grid-template-columns',
]);

type Declaration = {
  file: string;
  line: number;
  selector: string;
  property: string;
  value: string;
  minWidth: number;
};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = resolve(dir, name);
    if (name === 'node_modules') return [];
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function rel(file: string): string {
  return relative(SRC, file).replaceAll('\\', '/');
}

function blankOutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, ' '),
  );
}

function readTokens(): Map<string, string> {
  const css = blankOutComments(
    readFileSync(resolve(SRC, 'styles/tokens.css'), 'utf8'),
  );
  const tokens = new Map<string, string>();
  for (const match of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (!tokens.has(match[1])) tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

const TOKENS = readTokens();

function resolveVars(value: string, depth = 0): string {
  if (depth > 5) return value;
  const next = value.replace(
    /var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/g,
    (whole, name: string) => TOKENS.get(name) ?? whole,
  );
  return next === value ? value : resolveVars(next, depth + 1);
}

function parseDeclarations(file: string): Declaration[] {
  const css = blankOutComments(readFileSync(file, 'utf8'));
  const result: Declaration[] = [];
  const stack: { prelude: string; minWidth: number }[] = [];
  let buffer = '';
  let line = 1;
  let startLine = 1;

  for (const char of css) {
    if (char === '\n') line += 1;
    if (char === '{') {
      const prelude = buffer.trim();
      const bound =
        /^@media[^{]*\(\s*min-width\s*:\s*(\d+(?:\.\d+)?)px\s*\)/.exec(prelude);
      stack.push({ prelude, minWidth: bound ? Number(bound[1]) : 0 });
      buffer = '';
      startLine = line;
    } else if (char === '}') {
      stack.pop();
      buffer = '';
      startLine = line;
    } else if (char === ';') {
      const colon = buffer.indexOf(':');
      if (colon > 0 && stack.length > 0) {
        const selector =
          stack.filter((frame) => !frame.prelude.startsWith('@')).at(-1)
            ?.prelude ?? '';
        result.push({
          file,
          line: startLine,
          selector,
          property: buffer.slice(0, colon).trim(),
          value: buffer.slice(colon + 1).trim(),
          minWidth: stack.reduce(
            (max, frame) => Math.max(max, frame.minWidth),
            0,
          ),
        });
      }
      buffer = '';
      startLine = line;
    } else {
      if (buffer.trim() === '') startLine = line;
      buffer += char;
    }
  }
  return result;
}

function isProduction(file: string): boolean {
  const path = rel(file);
  return path.endsWith('.module.css') && !path.includes('/(dev)/');
}

function fixedPixels(value: string): number[] {
  const withoutFluid = value.replace(
    /(?:minmax|repeat)\([^()]*\b(?:auto-fill|auto-fit)\b[^()]*\)/g,
    '',
  );
  return [
    ...withoutFluid.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)(px|rem)\b/g),
  ].map((match) => Number(match[1]) * (match[2] === 'rem' ? ROOT_PX : 1));
}

function scrollsHorizontally(file: string): boolean {
  return /overflow-x\s*:\s*(?:auto|scroll)/.test(readFileSync(file, 'utf8'));
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}

function describeDeclaration(item: Declaration): string {
  return `${rel(item.file)}:${item.line}: ${item.selector} { ${item.property}: ${item.value} }`;
}

describe('layout widths guard', () => {
  const files = walk(SRC).filter(isProduction);
  const declarations = files.flatMap(parseDeclarations);
  const stepLayout = declarations.filter((item) =>
    rel(item.file).includes('StepLayout'),
  );

  it('finds production css to check', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(declarations.length).toBeGreaterThan(0);
    expect(stepLayout.length).toBeGreaterThan(0);
    expect(
      files.filter((file) => rel(file).startsWith('features/admin/')).length,
    ).toBeGreaterThan(0);
  });

  it('defines the layout tokens it relies on', () => {
    for (const name of [
      '--layout-aside-width-tablet',
      '--layout-picker-min-width',
      '--layout-aside-min-width',
    ]) {
      expect(TOKENS.get(name), name).toMatch(/^\d+(?:\.\d+)?rem$/);
    }
  });

  it('never sizes anything by the viewport width', () => {
    const offenders = declarations
      .filter((item) => WIDTH_PROPERTIES.has(item.property))
      .filter((item) => /\d\s*vw\b/.test(resolveVars(item.value)));
    expect(offenders.map(describeDeclaration)).toEqual([]);
  });

  it('keeps fixed widths within the smallest viewport unless a min-width query admits them', () => {
    const offenders = declarations
      .filter((item) => WIDTH_PROPERTIES.has(item.property))
      .filter((item) => !scrollsHorizontally(item.file))
      .filter((item) => {
        const budget = item.minWidth === 0 ? SMALLEST : item.minWidth;
        return sum(fixedPixels(resolveVars(item.value))) > budget;
      });
    expect(offenders.map(describeDeclaration)).toEqual([]);
  });

  it('leaves the fluid column of a fixed-plus-fluid grid at least half the breakpoint', () => {
    const grids = declarations.filter(
      (item) =>
        item.property === 'grid-template-columns' &&
        item.minWidth > 0 &&
        fixedPixels(resolveVars(item.value)).length > 0,
    );
    expect(grids.length).toBeGreaterThan(0);
    const tight = grids.filter(
      (item) => sum(fixedPixels(resolveVars(item.value))) > item.minWidth / 2,
    );
    expect(tight.map(describeDeclaration)).toEqual([]);
  });

  it('allows no negative margins that push content out of the viewport', () => {
    const offenders = declarations
      .filter((item) => item.property.startsWith('margin'))
      .filter((item) => !item.value.includes('--stroke-'))
      .filter((item) => /(?<![\w.])-\d/.test(resolveVars(item.value)));
    expect(offenders.map(describeDeclaration)).toEqual([]);
  });

  it('sticks the cost panel to the viewport bottom instead of fixing it', () => {
    expect(
      stepLayout.filter(
        (item) => item.property === 'position' && item.value === 'fixed',
      ),
    ).toEqual([]);

    const sticky = stepLayout.filter(
      (item) =>
        item.selector === '.cost' &&
        item.property === 'position' &&
        item.value === 'sticky' &&
        item.minWidth === 0,
    );
    expect(sticky).toHaveLength(1);

    const bottom = stepLayout.find(
      (item) =>
        item.selector === '.cost' &&
        item.property === 'bottom' &&
        item.value === '0' &&
        item.minWidth === 0,
    );
    expect(bottom).toBeDefined();
  });

  it('flattens the aside below the tablet breakpoint so the cost panel spans the whole step', () => {
    const flattened = stepLayout.find(
      (item) =>
        item.selector === '.aside' &&
        item.property === 'display' &&
        item.value === 'contents' &&
        item.minWidth === 0,
    );
    expect(flattened).toBeDefined();
  });

  it('sizes every length token in rem so the page scales with the root font size', () => {
    const lengths = [...TOKENS].filter(
      ([name, value]) =>
        /(?<![\w.-])\d+(?:\.\d+)?px\b/.test(value) && !PX_ALLOWLIST.has(name),
    );
    expect(lengths.map(([name, value]) => `${name}: ${value}`)).toEqual([]);
  });

  it('scales the root font size proportionally from the desktop floor and never below the user preference', () => {
    const css = blankOutComments(
      readFileSync(resolve(SRC, 'styles/global.css'), 'utf8'),
    );
    const match = new RegExp(
      String.raw`@media \(min-width: ${SCALING_FROM}px\)\s*\{\s*html\s*\{\s*font-size:\s*max\(100%,\s*([\d.]+)vw\)`,
    ).exec(css);
    expect(match).not.toBeNull();
    expect(Number(match?.[1]) * SCALING_FROM).toBeCloseTo(ROOT_PX * 100, 1);
  });

  it('switches the picker column at the same breakpoint as useIsWide', () => {
    const atWide = stepLayout.filter(
      (item) => item.minWidth === WIDE_BREAKPOINT,
    );
    expect(
      atWide.some(
        (item) =>
          item.selector === '.withPicker' &&
          item.property === 'grid-template-columns',
      ),
    ).toBe(true);
    expect(
      atWide.some(
        (item) =>
          item.selector === '.picker' &&
          item.property === 'display' &&
          item.value === 'block',
      ),
    ).toBe(true);
    expect(
      stepLayout.filter(
        (item) => item.minWidth > TABLET && item.minWidth !== WIDE_BREAKPOINT,
      ),
    ).toEqual([]);
  });

  it('keeps one composition from the tablet width up', () => {
    const wide = declarations.filter(
      (item) =>
        item.minWidth > TABLET &&
        !rel(item.file).includes('/(dev)/') &&
        !(
          rel(item.file) === ADMIN_SHELL_STYLES &&
          item.minWidth === ADMIN_SIDEBAR_BREAKPOINT
        ) &&
        !(
          rel(item.file) === PICKER_STYLES &&
          item.minWidth === WIDE_BREAKPOINT &&
          (item.selector === '.withPicker' || item.selector === '.picker')
        ),
    );
    expect(wide.map(describeDeclaration)).toEqual([]);
  });

  it('scales text with the root font size so 200% zoom works', () => {
    const sizeTokens = [...TOKENS].filter(
      ([name]) =>
        /^--[\w-]*size$/.test(name) && /^--(?:text|tape|cut)-/.test(name),
    );
    expect(sizeTokens.length).toBeGreaterThan(0);
    const fixedTokens = sizeTokens.filter(([, value]) =>
      /\d(?:px|pt)\b/.test(value),
    );
    expect(fixedTokens.map(([name, value]) => `${name}: ${value}`)).toEqual([]);

    const offenders = declarations
      .filter((item) => item.property === 'font-size')
      .filter((item) => /\d(?:px|vw|vh|pt)\b/.test(resolveVars(item.value)));
    expect(offenders.map(describeDeclaration)).toEqual([]);
  });

  it('does not clip layout boxes to a fixed pixel height', () => {
    const offenders = declarations
      .filter((item) => rel(item.file).startsWith('components/layout/'))
      .filter(
        (item) => item.property === 'height' || item.property === 'max-height',
      )
      .filter((item) => /\d+px\b/.test(resolveVars(item.value)));
    expect(offenders.map(describeDeclaration)).toEqual([]);
  });
});
