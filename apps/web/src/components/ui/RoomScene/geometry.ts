export type Point = readonly [number, number];

export type RoomSize = {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
};

export type Label = {
  x: number;
  y: number;
  rotation: number;
};

export type Segment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type SectionKind = 'floor' | 'wall' | 'ceiling';

export type SectionCut = {
  line: Segment;
  ticks: string;
  labels: Label[];
};

export type SceneGeometry = {
  viewBox: string;
  aspectRatio: string;
  floor: string;
  rightWall: string;
  leftWall: string;
  outline: string;
  edges: string;
  backLeft: Segment;
  dimensionPaths: string[];
  width: Label;
  length: Label;
  height: Label;
  cut?: SectionCut;
  place: (label: Label) => { left: string; top: string };
  tileUnit: (millimetres: number) => number;
  floorTransform: string;
  rightWallTransform: string;
  leftWallTransform: string;
};

const SCALE = 26;
const COS = Math.sqrt(3) / 2;
const SIN = 0.5;
export const LABEL_HALF_WIDTH = 26;
export const LABEL_HALF_HEIGHT = 10;
const PADDING = 6;
const CUT_POSITION = 0.55;
const CUT_BEFORE = 0.6;
const CUT_AFTER = 0.9;
const CUT_TICK: Point = [-8, 12];
const CUT_START_LABEL: Point = [-13, -5];
const CUT_END_LABEL: Point = [-19, 21];
const CUT_MARK_HALF: Point = [9, 9];
const CUT_MARK_RADII = [14, 20, 26, 32, 40, 48];
const CUT_MARK_TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8];

export type Box = { center: Point; half: Point };

export function crossesBox(
  from: Point,
  to: Point,
  { center, half }: Box,
): boolean {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const sides: [number, number][] = [
    [-dx, from[0] - (center[0] - half[0])],
    [dx, center[0] + half[0] - from[0]],
    [-dy, from[1] - (center[1] - half[1])],
    [dy, center[1] + half[1] - from[1]],
  ];
  let enter = 0;
  let leave = 1;
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return false;
    } else if (p < 0) {
      enter = Math.max(enter, q / p);
    } else {
      leave = Math.min(leave, q / p);
    }
  }
  return enter <= leave;
}

export function overlaps(a: Box, b: Box): boolean {
  return (
    Math.abs(a.center[0] - b.center[0]) < a.half[0] + b.half[0] &&
    Math.abs(a.center[1] - b.center[1]) < a.half[1] + b.half[1]
  );
}

function freeSpot(
  anchor: Point,
  away: Point,
  blockers: readonly [Point, Point][],
  boxes: readonly Box[],
): Point {
  const heading = Math.atan2(away[1], away[0]);
  for (const radius of CUT_MARK_RADII) {
    for (const turn of CUT_MARK_TURNS) {
      const angle = heading + (turn * Math.PI) / 8;
      const center = move(
        anchor,
        radius * Math.cos(angle),
        radius * Math.sin(angle),
      );
      const box = { center, half: CUT_MARK_HALF };
      if (
        blockers.every(([from, to]) => !crossesBox(from, to, box)) &&
        boxes.every((other) => !overlaps(box, other))
      ) {
        return center;
      }
    }
  }
  return move(anchor, away[0] * CUT_MARK_RADII[0], away[1] * CUT_MARK_RADII[0]);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export function points(list: readonly Point[]): string {
  return list.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');
}

export function at(a: number, b: number, z: number): Point {
  return [(a - b) * COS * SCALE, (a + b) * SIN * SCALE - z * SCALE];
}

function move(point: Point, dx: number, dy: number): Point {
  return [point[0] + dx, point[1] + dy];
}

function line(from: Point, to: Point): string {
  return `M${round(from[0])} ${round(from[1])}L${round(to[0])} ${round(to[1])}`;
}

function barbs(at: Point, relative: string): string {
  return `M${round(at[0])} ${round(at[1])} ${relative}`;
}

function middle(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function segment(from: Point, to: Point): Segment {
  return {
    x1: round(from[0]),
    y1: round(from[1]),
    x2: round(to[0]),
    y2: round(to[1]),
  };
}

export function computeGeometry(
  lengthCm: number,
  widthCm: number,
  heightCm: number,
  section?: SectionKind,
): SceneGeometry {
  const length = (lengthCm / 100) * SCALE;
  const width = (widthCm / 100) * SCALE;
  const height = (heightCm / 100) * SCALE;

  const back: Point = [0, 0];
  const right: Point = [COS * length, SIN * length];
  const left: Point = [-COS * width, SIN * width];
  const front: Point = [right[0] + left[0], right[1] + left[1]];
  const backTop = move(back, 0, -height);
  const rightTop = move(right, 0, -height);
  const leftTop = move(left, 0, -height);

  const widthStart = move(right, 15.5, 9.2);
  const widthEnd = move(front, 15.5, 9.2);
  const lengthStart = move(left, -16, 9.2);
  const lengthEnd = move(front, -16, 9.2);
  const heightX = right[0] + 17.5;
  const heightStart: Point = [heightX, rightTop[1]];
  const heightEnd: Point = [heightX, right[1]];

  const extend = (from: Point, near: Point, far: Point) =>
    line(move(from, near[0], near[1]), move(from, far[0], far[1]));
  const widthNear: Point = [1.5, 3.4];
  const widthFar: Point = [19.5, 13.8];
  const lengthNear: Point = [-2, 3.2];
  const lengthFar: Point = [-20, 13.6];

  const dimensionPaths = [
    line(widthStart, widthEnd),
    extend(right, widthNear, widthFar),
    extend(front, widthNear, widthFar),
    line(lengthStart, lengthEnd),
    extend(left, lengthNear, lengthFar),
    extend(front, lengthNear, lengthFar),
    line(heightStart, heightEnd),
    line(move(rightTop, 3.5, 0), move(rightTop, 23.5, 0)),
    line(move(right, 3.5, 0), move(right, 23.5, 0)),
    barbs(widthStart, 'l-9 1 m9 -1 l-4 8'),
    barbs(widthEnd, 'l9 -1 m-9 1 l4 -8'),
    barbs(lengthStart, 'l8 3 m-8 -3 l5 7'),
    barbs(lengthEnd, 'l-8 -3 m8 3 l-5 -7'),
    barbs(heightStart, 'l-3.5 8 m3.5 -8 l3.5 8'),
    barbs(heightEnd, 'l-3.5 -8 m3.5 8 l3.5 -8'),
  ];

  const widthMiddle = middle(widthStart, widthEnd);
  const lengthMiddle = middle(lengthStart, lengthEnd);
  const heightMiddle = middle(heightStart, heightEnd);

  const labels = {
    width: {
      x: widthMiddle[0] + 21.2,
      y: widthMiddle[1] + 11.7,
      rotation: -30,
    },
    length: {
      x: lengthMiddle[0] - 21.2,
      y: lengthMiddle[1] + 15.6,
      rotation: 30,
    },
    height: {
      x: heightMiddle[0] + 21.6,
      y: heightMiddle[1] + 2.8,
      rotation: 0,
    },
  };

  const extent: Point[] = [
    back,
    right,
    left,
    front,
    backTop,
    rightTop,
    leftTop,
    widthStart,
    widthEnd,
    lengthStart,
    lengthEnd,
    heightStart,
    heightEnd,
    move(widthEnd, 4, 14),
    move(lengthEnd, -20, 14),
  ];
  for (const label of Object.values(labels)) {
    extent.push(
      [label.x - LABEL_HALF_WIDTH, label.y - LABEL_HALF_HEIGHT],
      [label.x + LABEL_HALF_WIDTH, label.y + LABEL_HALF_HEIGHT],
    );
  }
  const outline = [leftTop, backTop, rightTop, right, front, left, leftTop];
  const blockers: [Point, Point][] = [
    ...outline
      .slice(1)
      .map((point, index): [Point, Point] => [outline[index], point]),
    [backTop, back],
    [back, right],
    [widthStart, widthEnd],
    [lengthStart, lengthEnd],
    [heightStart, heightEnd],
    [move(right, ...widthNear), move(right, ...widthFar)],
    [move(front, ...widthNear), move(front, ...widthFar)],
    [move(left, ...lengthNear), move(left, ...lengthFar)],
    [move(front, ...lengthNear), move(front, ...lengthFar)],
    [move(rightTop, 3.5, 0), move(rightTop, 23.5, 0)],
    [move(right, 3.5, 0), move(right, 23.5, 0)],
  ];
  const dimensionBoxes: Box[] = Object.values(labels).map((label) => ({
    center: [label.x, label.y],
    half: [LABEL_HALF_WIDTH, LABEL_HALF_HEIGHT],
  }));
  const wallMarks = (start: Point, end: Point, tick: Point): Label[] => {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const along: Point = [
      (end[0] - start[0]) / length,
      (end[1] - start[1]) / length,
    ];
    const cutBlockers: [Point, Point][] = [
      ...blockers,
      [start, end],
      [start, move(start, ...tick)],
      [end, move(end, ...tick)],
    ];
    const first = freeSpot(
      start,
      [-along[0], -along[1]],
      cutBlockers,
      dimensionBoxes,
    );
    const second = freeSpot(end, along, cutBlockers, [
      ...dimensionBoxes,
      { center: first, half: CUT_MARK_HALF },
    ]);
    return [first, second].map(([x, y]) => ({ x, y, rotation: 0 }));
  };
  let cut: SectionCut | undefined;
  if (section) {
    const lengthM = lengthCm / 100;
    const widthM = widthCm / 100;
    const heightM = heightCm / 100;
    const [start, end] =
      section === 'wall'
        ? [
            at(CUT_POSITION * lengthM, -CUT_BEFORE, heightM / 2),
            at(CUT_POSITION * lengthM, widthM + CUT_AFTER, heightM / 2),
          ]
        : [
            at(
              -CUT_BEFORE,
              CUT_POSITION * widthM,
              section === 'ceiling' ? heightM : 0,
            ),
            at(
              lengthM + CUT_AFTER,
              CUT_POSITION * widthM,
              section === 'ceiling' ? heightM : 0,
            ),
          ];
    const side = section === 'wall' ? -1 : 1;
    const toSide = ([x, y]: Point): Point => [x * side, y];
    const tickOffset = toSide(CUT_TICK);
    const tick = (from: Point) =>
      barbs(from, `l${tickOffset[0]} ${tickOffset[1]}`);
    const toLabel = ([x, y]: Point): Label => ({ x, y, rotation: 0 });
    const labels =
      section === 'wall'
        ? wallMarks(start, end, tickOffset)
        : [
            toLabel(move(start, ...CUT_START_LABEL)),
            toLabel(move(end, ...CUT_END_LABEL)),
          ];
    cut = {
      line: segment(start, end),
      ticks: `${tick(start)}${tick(end)}`,
      labels,
    };
    extent.push(
      start,
      end,
      move(start, ...tickOffset),
      move(end, ...tickOffset),
    );
    for (const label of labels) {
      extent.push(
        [label.x - LABEL_HALF_WIDTH / 2, label.y - LABEL_HALF_HEIGHT],
        [label.x + LABEL_HALF_WIDTH / 2, label.y + LABEL_HALF_HEIGHT],
      );
    }
  }
  const minX = Math.min(...extent.map(([x]) => x)) - PADDING;
  const maxX = Math.max(...extent.map(([x]) => x)) + PADDING;
  const minY = Math.min(...extent.map(([, y]) => y)) - PADDING;
  const maxY = Math.max(...extent.map(([, y]) => y)) + PADDING;
  const boxWidth = maxX - minX;
  const boxHeight = maxY - minY;

  return {
    viewBox: [minX, minY, boxWidth, boxHeight].map(round).join(' '),
    aspectRatio: `${round(boxWidth)} / ${round(boxHeight)}`,
    floor: points([back, right, front, left]),
    rightWall: points([backTop, rightTop, right, back]),
    leftWall: points([backTop, leftTop, left, back]),
    outline: points([leftTop, backTop, rightTop, right, front, left, leftTop]),
    edges: points([backTop, back, right]),
    backLeft: segment(back, left),
    cut,
    dimensionPaths,
    ...labels,
    tileUnit: (millimetres) => (millimetres / 1000) * SCALE,
    floorTransform: `matrix(${COS} ${SIN} ${-COS} ${SIN} 0 0)`,
    rightWallTransform: `matrix(${COS} ${SIN} 0 1 0 ${round(-height)})`,
    leftWallTransform: `matrix(${-COS} ${SIN} 0 1 0 ${round(-height)})`,
    place: (label) => ({
      left: `${round(((label.x - minX) / boxWidth) * 100)}%`,
      top: `${round(((label.y - minY) / boxHeight) * 100)}%`,
    }),
  };
}
