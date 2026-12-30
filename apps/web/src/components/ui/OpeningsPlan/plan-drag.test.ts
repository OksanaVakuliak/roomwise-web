import { describe, expect, it } from 'vitest';
import { dragTarget, nudgeDelta, wallPoint } from './plan-drag';

const size = { length: 5000, width: 4000 };

function drag(
  point: { x: number; y: number },
  wall: 'A' | 'B' | 'C' | 'D' = 'B',
  grabMm = 0,
  widthMm = 1000,
) {
  return dragTarget({ size, point, current: { wall, widthMm }, grabMm });
}

describe('wallPoint', () => {
  it.each([
    ['A', { x: 0, y: 3000 }],
    ['B', { x: 1000, y: 0 }],
    ['C', { x: 5000, y: 1000 }],
    ['D', { x: 4000, y: 4000 }],
  ] as const)('runs clockwise along wall %s', (wall, expected) => {
    expect(wallPoint(size, wall, 1000)).toEqual(expected);
  });
});

describe('dragTarget', () => {
  it.each([
    ['A', { x: 100, y: 2500 }, 1500],
    ['B', { x: 1500, y: 100 }, 1500],
    ['C', { x: 4900, y: 1500 }, 1500],
    ['D', { x: 3500, y: 3900 }, 1500],
  ] as const)('measures the offset along wall %s', (wall, point, offsetMm) => {
    expect(drag(point, wall)).toEqual({ wall, offsetMm });
  });

  it('keeps the grabbed point under the pointer', () => {
    expect(drag({ x: 2500, y: 0 }, 'B', 700)).toEqual({
      wall: 'B',
      offsetMm: 1800,
    });
  });

  it('centres the opening after moving to another wall', () => {
    expect(drag({ x: 0, y: 2000 }, 'B', 700)).toEqual({
      wall: 'A',
      offsetMm: 1500,
    });
  });

  it('stays on the current wall until another is nearer by 150 mm', () => {
    expect(drag({ x: 300, y: 449 }, 'B').wall).toBe('B');
    expect(drag({ x: 300, y: 450 }, 'B').wall).toBe('A');
    expect(drag({ x: 449, y: 300 }, 'A').wall).toBe('A');
    expect(drag({ x: 450, y: 300 }, 'A').wall).toBe('B');
  });

  it('rounds the offset to 50 mm steps', () => {
    expect(drag({ x: 1524, y: 0 }).offsetMm).toBe(1500);
    expect(drag({ x: 1525, y: 0 }).offsetMm).toBe(1550);
  });

  it('keeps the opening within the wall', () => {
    expect(drag({ x: 100, y: 0 }, 'B', 500).offsetMm).toBe(0);
    expect(drag({ x: 4990, y: 0 }, 'B').offsetMm).toBe(4000);
    expect(drag({ x: 2000, y: 0 }, 'B', 0, 6000).offsetMm).toBe(0);
    expect(drag({ x: 5000, y: 0 }, 'B', 0, 830).offsetMm).toBe(4170);
  });

  it.each([
    [{ x: -900, y: 2000 }, 'A'],
    [{ x: 2000, y: -900 }, 'B'],
    [{ x: 5900, y: 2000 }, 'C'],
    [{ x: 2000, y: 4900 }, 'D'],
    [{ x: 6000, y: 4200 }, 'C'],
  ] as const)(
    'takes the nearest wall for the outside point %o',
    (point, wall) => {
      expect(drag(point, 'B').wall).toBe(wall);
    },
  );
});

describe('nudgeDelta', () => {
  it.each([
    ['A', 'ArrowUp', 'ArrowDown', ['ArrowLeft', 'ArrowRight']],
    ['B', 'ArrowRight', 'ArrowLeft', ['ArrowUp', 'ArrowDown']],
    ['C', 'ArrowDown', 'ArrowUp', ['ArrowLeft', 'ArrowRight']],
    ['D', 'ArrowLeft', 'ArrowRight', ['ArrowUp', 'ArrowDown']],
  ] as const)('follows the screen on wall %s', (wall, more, less, others) => {
    expect(nudgeDelta(wall, more, false)).toBe(50);
    expect(nudgeDelta(wall, less, false)).toBe(-50);
    expect(nudgeDelta(wall, more, true)).toBe(10);
    expect(nudgeDelta(wall, less, true)).toBe(-10);
    for (const key of [...others, 'Enter', ' ', 'Home']) {
      expect(nudgeDelta(wall, key, false)).toBeNull();
    }
  });
});
