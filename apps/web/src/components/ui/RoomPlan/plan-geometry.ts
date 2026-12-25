import type { PlacedOpening } from '@roomwise/calc-engine';

type Wall = PlacedOpening['wall'];
type Point = readonly [number, number];

export type PlanSize = { length: number; width: number };

export type PlanPart = {
  part: 'gap' | 'swing' | 'leaf' | 'window' | 'arch';
  d: string;
};

type WallFrame = {
  start: number;
  length: number;
  at: (along: number, inset?: number) => Point;
};

const INNER_LINE_M = 0.25;
const ARCH_INSET_M = 0.08;
const BALCONY_DOOR_MAX_M = 0.7;
const WALLS: readonly Wall[] = ['A', 'B', 'C', 'D'];

const round = (value: number) => Math.round(value * 1000) / 1000;
const point = ([x, y]: Point) => `${round(x)} ${round(y)}`;
const line = (from: Point, to: Point) => `M${point(from)}L${point(to)}`;

function wallFrames({ length, width }: PlanSize): Record<Wall, WallFrame> {
  return {
    A: {
      start: 0,
      length: width,
      at: (along, inset = 0) => [inset, width - along],
    },
    B: {
      start: width,
      length,
      at: (along, inset = 0) => [along, inset],
    },
    C: {
      start: width + length,
      length: width,
      at: (along, inset = 0) => [length - inset, along],
    },
    D: {
      start: 2 * width + length,
      length,
      at: (along, inset = 0) => [length - along, width - inset],
    },
  };
}

export function contourPath(
  size: PlanSize,
  openings: readonly PlacedOpening[],
): string {
  const frames = wallFrames(size);
  const perimeter = 2 * (size.length + size.width);
  const gaps = openings
    .map(({ wall, offsetMm, widthMm }) => {
      const from = frames[wall].start + offsetMm / 1000;
      return { from, to: from + widthMm / 1000 };
    })
    .sort((first, second) => first.from - second.from);

  if (gaps.length === 0) {
    const corners = WALLS.map((wall) => point(frames[wall].at(0)));
    return `M${corners.join('L')}Z`;
  }

  const pointAt = (distance: number) => {
    const onPerimeter = distance % perimeter;
    const frame =
      frames[
        WALLS.findLast((wall) => frames[wall].start <= onPerimeter) ?? 'A'
      ];
    return point(frame.at(onPerimeter - frame.start));
  };
  const corners = [0, perimeter].flatMap((lap) =>
    WALLS.map((wall) => lap + frames[wall].start),
  );

  return gaps
    .map((gap, index) => {
      const next = gaps[index + 1]?.from ?? gaps[0].from + perimeter;
      const passed = corners.filter(
        (corner) => corner > gap.to && corner < next,
      );
      return `M${[gap.to, ...passed, next].map(pointAt).join('L')}`;
    })
    .join('');
}

function swing(frame: WallFrame, from: number, width: number): PlanPart {
  const radius = round(width);
  const hinge = point(frame.at(from));
  const tip = point(frame.at(from, width));
  const jamb = point(frame.at(from + width));
  return {
    part: 'swing',
    d: `M${hinge}L${tip}A${radius} ${radius} 0 0 0 ${jamb}`,
  };
}

function windowLines(frame: WallFrame, from: number, to: number): PlanPart {
  const inner = (along: number) => frame.at(along, INNER_LINE_M);
  return {
    part: 'window',
    d: [
      line(frame.at(from), frame.at(to)),
      line(inner(from), inner(to)),
      line(frame.at(from), inner(from)),
      line(frame.at(to), inner(to)),
    ].join(''),
  };
}

function slidingLeaf(
  frame: WallFrame,
  from: number,
  width: number,
  freeBefore: number,
): PlanPart {
  const start = from - Math.min(width, freeBefore) / 2;
  return {
    part: 'leaf',
    d: line(
      frame.at(start, INNER_LINE_M),
      frame.at(start + width, INNER_LINE_M),
    ),
  };
}

function freeSpaceBefore(
  { wall, offsetMm }: PlacedOpening,
  openings: readonly PlacedOpening[],
): number {
  const ends = openings
    .filter((other) => other.wall === wall && other.offsetMm < offsetMm)
    .map((other) => other.offsetMm + other.widthMm);
  return Math.max(offsetMm - Math.max(0, ...ends), 0) / 1000;
}

export function openingParts(
  size: PlanSize,
  opening: PlacedOpening,
  openings: readonly PlacedOpening[],
): PlanPart[] {
  const { kind, wall, offsetMm, widthMm } = opening;
  const frame = wallFrames(size)[wall];
  const from = offsetMm / 1000;
  const width = widthMm / 1000;
  const to = from + width;

  if (kind === 'ARCH') {
    return [
      {
        part: 'arch',
        d: line(frame.at(from, ARCH_INSET_M), frame.at(to, ARCH_INSET_M)),
      },
    ];
  }

  const gap = (end: number): PlanPart => ({
    part: 'gap',
    d: line(frame.at(from), frame.at(end)),
  });
  switch (kind) {
    case 'WINDOW':
      return [windowLines(frame, from, to)];
    case 'DOOR_SLIDING':
      return [
        gap(to),
        slidingLeaf(frame, from, width, freeSpaceBefore(opening, openings)),
      ];
    case 'BALCONY_BLOCK': {
      const door = Math.min(BALCONY_DOOR_MAX_M, width / 2);
      return [
        gap(from + door),
        swing(frame, from, door),
        windowLines(frame, from + door, to),
      ];
    }
    default:
      return [gap(to), swing(frame, from, width)];
  }
}
