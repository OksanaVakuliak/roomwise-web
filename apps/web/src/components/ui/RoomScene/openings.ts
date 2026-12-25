import type { OpeningKind } from '@roomwise/calc-engine';
import { BALCONY_PARAPET_MM } from '@/lib/elements/parapet';
import { at, type Point, points, type RoomSize } from './geometry';

export type SceneWall = 'A' | 'B' | 'C' | 'D';

export type SceneSill = { depthCm: number; thicknessCm: number };

export type SceneOpening = {
  id: string;
  wall: SceneWall;
  kind: OpeningKind;
  offsetCm: number;
  bottomCm: number;
  widthCm: number;
  heightCm: number;
  sill?: SceneSill | null;
};

export type SceneSkirting = {
  heightCm: number;
  runs: { wall: SceneWall; fromCm: number; toCm: number }[];
};

export type ShapeTone =
  | 'base'
  | 'floorReveal'
  | 'void'
  | 'leaf'
  | 'frame'
  | 'glass'
  | 'line'
  | 'handle'
  | 'slab';

export type Shape = { tone: ShapeTone; points: string; closed: boolean };

export type OpeningDrawing = {
  id: string;
  kind: OpeningKind;
  wall: VisibleWall;
  hole: string;
  outline: Shape;
  inside: Shape[];
  front: Shape[];
};

export type SkirtingStrip = { key: string; points: string };

type VisibleWall = 'A' | 'B';

type Rect = { x0: number; x1: number; z0: number; z1: number };

type WallPoint = readonly [number, number];

type Place = (outline: readonly WallPoint[], into?: number) => string;

type Hole = Rect & { outline: WallPoint[] };

type Context = {
  place: Place;
  hole: Hole;
  wall: VisibleWall;
  wallEnd: number;
  widthCm: number;
  thickness: number;
  sill: SceneSill | null;
};

type Drawn = Pick<OpeningDrawing, 'inside' | 'front'>;

const ARCH_SEGMENTS = 24;
const FRAME = 0.08;
const FRAME_MAX_SHARE = 0.25;
const HANDLE_HEIGHT = 1;
const LEVER_LENGTH = 0.14;
const PULL_LENGTH = 0.4;
const KNOB_LENGTH = 0.14;
const SLIDING_STAND = 0.04;
const RAIL = 0.08;
const ONE_MULLION_FROM_CM = 100;
const TWO_MULLIONS_FROM_CM = 200;
const BALCONY_DOOR = 0.7;
const BALCONY_POST = 0.06;
const BALCONY_DOOR_PANEL = 0.8;
const BALCONY_PARAPET = BALCONY_PARAPET_MM / 1000;
const BALCONY_FANLIGHT = 0.35;
const SILL_HORN = 0.05;

function isVisible(wall: SceneWall): wall is VisibleWall {
  return wall === 'A' || wall === 'B';
}

function wallLength(wall: VisibleWall, room: RoomSize): number {
  return (wall === 'A' ? room.widthCm : room.lengthCm) / 100;
}

function placeOn(wall: VisibleWall, room: RoomSize): Place {
  const width = room.widthCm / 100;
  const project = ([along, z]: WallPoint, into: number): Point =>
    wall === 'A' ? at(into, width - along, z) : at(along, into, z);
  return (outline, into = 0) =>
    points(outline.map((point) => project(point, into)));
}

function corners({ x0, x1, z0, z1 }: Rect): WallPoint[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

function archOutline({ x0, x1, z0, z1 }: Rect): WallPoint[] {
  const radiusX = (x1 - x0) / 2;
  const radiusZ = Math.min(radiusX, z1 - z0);
  const spring = z1 - radiusZ;
  const curve = Array.from(
    { length: ARCH_SEGMENTS + 1 },
    (_, index): WallPoint => {
      const angle = (Math.PI * index) / ARCH_SEGMENTS;
      return [
        x0 + radiusX + radiusX * Math.cos(angle),
        spring + radiusZ * Math.sin(angle),
      ];
    },
  );
  return [[x0, z0], [x1, z0], ...curve, [x0, z0]];
}

function clampHole(
  opening: SceneOpening,
  wall: VisibleWall,
  room: RoomSize,
): Hole | null {
  const rect = {
    x0: Math.max(opening.offsetCm / 100, 0),
    x1: Math.min(
      (opening.offsetCm + opening.widthCm) / 100,
      wallLength(wall, room),
    ),
    z0: Math.max(opening.bottomCm / 100, 0),
    z1: Math.min(
      (opening.bottomCm + opening.heightCm) / 100,
      room.heightCm / 100,
    ),
  };
  if (rect.x1 <= rect.x0 || rect.z1 <= rect.z0) return null;
  const outline = opening.kind === 'ARCH' ? archOutline(rect) : corners(rect);
  return { ...rect, outline };
}

function closed(tone: ShapeTone, shape: string): Shape {
  return { tone, points: shape, closed: true };
}

function open(tone: ShapeTone, shape: string): Shape {
  return { tone, points: shape, closed: false };
}

function visibleThrough({ hole, wall }: Context, depth: number): Rect {
  return {
    x0: wall === 'A' ? Math.min(hole.x0 + depth, hole.x1) : hole.x0,
    x1: wall === 'B' ? Math.max(hole.x1 - depth, hole.x0) : hole.x1,
    z0: hole.z0,
    z1: Math.max(hole.z1 - depth, hole.z0),
  };
}

function recess(
  context: Context,
  depth: number,
  back: ShapeTone,
  threshold: ShapeTone = 'frame',
): Shape[] {
  const { place, hole, wall } = context;
  const { x0, x1, z0 } = hole;
  const floorEdge = corners({ x0, x1, z0, z1: z0 }).slice(0, 2);
  const cornerX = wall === 'A' ? x1 : x0;
  return [
    closed('base', place(hole.outline)),
    closed(
      z0 > 0 ? 'floorReveal' : threshold,
      `${place(floorEdge)} ${place([...floorEdge].reverse(), -depth)}`,
    ),
    closed(back, place(hole.outline, -depth)),
    open('line', `${place([[cornerX, z0]])} ${place([[cornerX, z0]], -depth)}`),
  ];
}

function insideFrame({ x0, x1, z0, z1 }: Rect): Rect {
  const side = Math.min(FRAME, (x1 - x0) * FRAME_MAX_SHARE);
  const rail = Math.min(FRAME, (z1 - z0) * FRAME_MAX_SHARE);
  return { x0: x0 + side, x1: x1 - side, z0: z0 + rail, z1: z1 - rail };
}

function pane(
  { place }: Context,
  tone: ShapeTone,
  rect: Rect,
  depth: number,
): Shape[] {
  if (rect.x1 <= rect.x0 || rect.z1 <= rect.z0) return [];
  return [closed(tone, place(corners(rect), -depth))];
}

function stroke(
  context: Context,
  tone: ShapeTone,
  from: WallPoint,
  to: WallPoint,
  into: number,
): Shape {
  return open(tone, context.place([from, to], into));
}

function uprightHandle(
  context: Context,
  x: number,
  length: number,
  into: number,
): Shape {
  const centre = context.hole.z0 + HANDLE_HEIGHT;
  return stroke(
    context,
    'handle',
    [x, centre - length / 2],
    [x, centre + length / 2],
    into,
  );
}

function hingedDoor(context: Context, entrance: boolean): Drawn {
  const depth = context.thickness / 2;
  const leaf = insideFrame(visibleThrough(context, depth));
  const x = leaf.x1 - FRAME;
  const z = context.hole.z0 + HANDLE_HEIGHT;
  const handle = entrance
    ? uprightHandle(context, x, PULL_LENGTH, -depth)
    : stroke(context, 'handle', [x - LEVER_LENGTH, z], [x, z], -depth);
  return {
    inside: [
      ...recess(context, depth, 'leaf'),
      ...pane(context, 'line', leaf, depth),
      handle,
    ],
    front: [],
  };
}

function slidingDoor(context: Context): Drawn {
  const { place, hole } = context;
  const rail = hole.z1 - RAIL;
  return {
    inside: [],
    front: [
      closed('leaf', place(hole.outline, SLIDING_STAND)),
      stroke(context, 'line', [hole.x0, rail], [hole.x1, rail], SLIDING_STAND),
      uprightHandle(context, hole.x1 - 2 * FRAME, PULL_LENGTH, SLIDING_STAND),
    ],
  };
}

function drawSill(
  context: Context,
  from: number,
  to: number,
  top: number,
  leftHorn: number,
): Drawn {
  const { place, sill, thickness, wallEnd } = context;
  if (!sill) return { inside: [], front: [] };
  const x0 = Math.max(from - leftHorn, 0);
  const x1 = Math.min(to + SILL_HORN, wallEnd);
  const seat: WallPoint[] = [
    [from, top],
    [to, top],
  ];
  const depth = sill.depthCm / 100;
  const bottom = top - sill.thicknessCm / 100;
  const edge: WallPoint[] = [
    [x0, top],
    [x1, top],
  ];
  const under: WallPoint[] = [
    [x1, bottom],
    [x0, bottom],
  ];
  return {
    inside: [
      closed(
        'slab',
        `${place(seat)} ${place([...seat].reverse(), -thickness)}`,
      ),
    ],
    front: [
      closed('slab', `${place(edge)} ${place([...edge].reverse(), depth)}`),
      closed('slab', `${place(edge, depth)} ${place(under, depth)}`),
    ],
  };
}

function mullionCount(widthCm: number): number {
  if (widthCm >= TWO_MULLIONS_FROM_CM) return 2;
  return widthCm >= ONE_MULLION_FROM_CM ? 1 : 0;
}

function casementWindow(context: Context): Drawn {
  const { hole, thickness, widthCm } = context;
  const sash = insideFrame(visibleThrough(context, thickness));
  const count = mullionCount(widthCm);
  const top = hole.z0 + (context.sill?.thicknessCm ?? 0) / 100;
  const sill = drawSill(context, hole.x0, hole.x1, top, SILL_HORN);
  const mullions = Array.from({ length: count }, (_, index) => {
    const x = sash.x0 + ((sash.x1 - sash.x0) * (index + 1)) / (count + 1);
    return stroke(context, 'line', [x, sash.z0], [x, sash.z1], -thickness);
  });
  return {
    inside: [
      ...recess(context, thickness, 'frame'),
      ...pane(context, 'glass', sash, thickness),
      ...mullions,
      ...sill.inside,
    ],
    front: sill.front,
  };
}

function balconyBlock(context: Context): Drawn {
  const { hole, thickness } = context;
  const sash = insideFrame(visibleThrough(context, thickness));
  const post = hole.x0 + Math.min(BALCONY_DOOR, (hole.x1 - hole.x0) / 2);
  const side = { ...sash, x0: post + BALCONY_POST };
  const parapet = hole.z0 + BALCONY_PARAPET;
  const transom = sash.z1 - BALCONY_FANLIGHT;
  const door = { ...sash, x1: post, z0: hole.z0 + BALCONY_DOOR_PANEL };
  const sill =
    parapet < hole.z1
      ? drawSill(context, side.x0, hole.x1, parapet, 0)
      : { inside: [], front: [] };
  return {
    inside: [
      ...recess(context, thickness, 'frame'),
      ...pane(context, 'frame', { ...sash, x1: post, z1: door.z0 }, thickness),
      ...pane(context, 'frame', { ...side, z1: parapet }, thickness),
      ...pane(context, 'glass', door, thickness),
      ...pane(context, 'glass', { ...side, z0: parapet }, thickness),
      stroke(
        context,
        'line',
        [side.x0, transom],
        [side.x1, transom],
        -thickness,
      ),
      uprightHandle(context, post - FRAME / 2, KNOB_LENGTH, -thickness),
      ...sill.inside,
    ],
    front: sill.front,
  };
}

function archway(context: Context): Drawn {
  return {
    inside: recess(context, context.thickness, 'void', 'leaf'),
    front: [],
  };
}

const DRAWERS: Record<OpeningKind, (context: Context) => Drawn> = {
  DOOR_INTERIOR: (context) => hingedDoor(context, false),
  DOOR_ENTRANCE: (context) => hingedDoor(context, true),
  DOOR_SLIDING: slidingDoor,
  WINDOW: casementWindow,
  BALCONY_BLOCK: balconyBlock,
  ARCH: archway,
};

export function drawOpenings(
  room: RoomSize,
  openings: readonly SceneOpening[],
  wallThicknessCm: number,
): OpeningDrawing[] {
  return openings.flatMap((opening) => {
    const { id, kind, wall, sill = null } = opening;
    if (!isVisible(wall)) return [];
    const hole = clampHole(opening, wall, room);
    if (!hole) return [];
    const place = placeOn(wall, room);
    const thickness = wallThicknessCm / 100;
    const context = {
      place,
      hole,
      wall,
      wallEnd: wallLength(wall, room),
      widthCm: opening.widthCm,
      thickness,
      sill,
    };
    const { inside, front } = DRAWERS[kind](context);
    const outline = closed('line', place(hole.outline));
    return [
      {
        id,
        kind,
        wall,
        hole: outline.points,
        outline,
        inside,
        front,
      },
    ];
  });
}

export function drawSkirting(
  room: RoomSize,
  { heightCm, runs }: SceneSkirting,
): SkirtingStrip[] {
  return runs.flatMap(({ wall, fromCm, toCm }) => {
    if (!isVisible(wall)) return [];
    const x0 = Math.max(fromCm / 100, 0);
    const x1 = Math.min(toCm / 100, wallLength(wall, room));
    if (x1 <= x0) return [];
    const strip = corners({ x0, x1, z0: 0, z1: heightCm / 100 });
    return [
      { key: `${wall}:${fromCm}:${toCm}`, points: placeOn(wall, room)(strip) },
    ];
  });
}
