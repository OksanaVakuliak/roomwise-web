import { describe, expect, it } from 'vitest';
import { sceneElements } from '@/lib/elements/scene-elements';
import {
  makeBedroomLayout,
  makeLivingRoomLayout,
} from '@/test/fixtures/elements';
import {
  type Box,
  computeGeometry,
  crossesBox,
  LABEL_HALF_HEIGHT,
  LABEL_HALF_WIDTH,
  overlaps,
  type Point,
} from './geometry';
import {
  drawOpenings,
  drawSkirting,
  type OpeningDrawing,
  type SceneOpening,
} from './openings';

const room = { lengthCm: 400, widthCm: 350, heightCm: 270 };

function opening(overrides: Partial<SceneOpening> = {}): SceneOpening {
  return {
    id: 'one',
    wall: 'B',
    kind: 'WINDOW',
    offsetCm: 100,
    bottomCm: 100,
    widthCm: 100,
    heightCm: 100,
    sill: { depthCm: 25, thicknessCm: 3 },
    ...overrides,
  };
}

function draw(overrides: Partial<SceneOpening> = {}, thickness = 12) {
  const [drawing] = drawOpenings(room, [opening(overrides)], thickness);
  return drawing;
}

function tones(drawing: OpeningDrawing, tone: string) {
  return [...drawing.inside, ...drawing.front].filter(
    (shape) => shape.tone === tone,
  );
}

function parse(shape: string): Point[] {
  return shape.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return [x, y];
  });
}

function bounds(list: Point[]): Box {
  const xs = list.map(([x]) => x);
  const ys = list.map(([, y]) => y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  return {
    center: [(minX + maxX) / 2, (minY + maxY) / 2],
    half: [(maxX - minX) / 2, (maxY - minY) / 2],
  };
}

describe('drawOpenings', () => {
  it('projects an opening on wall B from the back corner', () => {
    expect(draw().hole).toBe('22.5,-13 45,0 45,-26 22.5,-39');
  });

  it('projects an opening on wall A from the corner nearest the viewer', () => {
    expect(draw({ wall: 'A' }).hole).toBe(
      '-56.3,6.5 -33.8,-6.5 -33.8,-32.5 -56.3,-19.5',
    );
  });

  it('draws nothing on the walls that are not visible', () => {
    expect(
      drawOpenings(
        room,
        [opening({ wall: 'C' }), opening({ id: 'two', wall: 'D' })],
        12,
      ),
    ).toEqual([]);
  });

  it('clamps an opening to its wall and drops an empty one', () => {
    expect(draw({ offsetCm: 350, widthCm: 100, heightCm: 500 }).hole).toBe(
      draw({ offsetCm: 350, widthCm: 50, heightCm: 170 }).hole,
    );
    expect(draw({ offsetCm: 400 })).toBeUndefined();
  });

  it.each([
    [12, '22.5,-13 45,0 47.7,-1.6 25.2,-14.6'],
    [24, '22.5,-13 45,0 50.4,-3.1 27.9,-16.1'],
  ])('makes the reveal of a %i cm wall that deep', (thickness, expected) => {
    expect(tones(draw({}, thickness), 'floorReveal')[0].points).toBe(expected);
  });

  it.each([
    ['A', 1],
    ['B', 0],
  ] as const)(
    'shows the side reveal of wall %s on the back corner side',
    (wall, index) => {
      const drawing = draw({ wall });
      const [edge] = tones(drawing, 'line');
      expect(parse(edge.points)[0]).toEqual(parse(drawing.hole)[index]);
    },
  );

  it('frames a window twice, splits a wide one and gives it a sill', () => {
    const narrow = draw({ widthCm: 90 });
    const wide = draw({ widthCm: 140 });
    expect(tones(wide, 'frame')).toHaveLength(1);
    expect(tones(wide, 'glass')).toHaveLength(1);
    expect(tones(wide, 'slab')).toHaveLength(3);
    expect(tones(wide, 'line').length).toBe(tones(narrow, 'line').length + 1);
  });

  it.each([
    [100, 2],
    [200, 3],
  ])('splits a %i cm window the same at every offset', (widthCm, lines) => {
    for (let offsetCm = 0; offsetCm <= 200; offsetCm += 5) {
      const drawing = draw({ offsetCm, widthCm });
      expect(tones(drawing, 'line')).toHaveLength(lines);
    }
  });

  it('runs the sill from the sash to the room', () => {
    const drawing = draw();
    const recessed = drawing.inside.filter(({ tone }) => tone === 'slab');
    expect(recessed).toHaveLength(1);
    expect(parse(recessed[0].points)[0]).toEqual([22.5, -13.8]);
  });

  it('keeps the sill on its wall next to a corner', () => {
    const [atStart] = draw({ offsetCm: 0 }).front;
    const [atEnd] = draw({ offsetCm: 300 }).front;
    expect(parse(atStart.points)[0][0]).toBe(0);
    expect(parse(atEnd.points)[1][0]).toBe(90.1);
  });

  it.each([
    [50, 50],
    [140, 50],
  ])('keeps the glass of a %i x %i cm window in a thick wall', (w, h) => {
    const drawing = draw({ widthCm: w, heightCm: h }, 38);
    expect(tones(drawing, 'glass')).toHaveLength(1);
  });

  it.each(['WINDOW', 'BALCONY_BLOCK'] as const)(
    'draws no sill on a %s without one',
    (kind) => {
      expect(tones(draw({ kind, sill: null }), 'slab')).toEqual([]);
    },
  );

  it('takes the sill depth from the opening', () => {
    const [top] = draw().front;
    const [deeper] = draw({ sill: { depthCm: 40, thicknessCm: 3 } }).front;
    expect(bounds(parse(deeper.points)).half[1]).toBeGreaterThan(
      bounds(parse(top.points)).half[1],
    );
  });

  it.each(['DOOR_INTERIOR', 'DOOR_ENTRANCE'] as const)(
    'draws a %s leaf with a handle inside the wall',
    (kind) => {
      const drawing = draw({ kind, bottomCm: 0, heightCm: 200 });
      expect(tones(drawing, 'leaf')).toHaveLength(1);
      expect(tones(drawing, 'handle')).toHaveLength(1);
      expect(drawing.front).toEqual([]);
    },
  );

  it('hangs a sliding leaf on the room side of the wall', () => {
    const drawing = draw({
      kind: 'DOOR_SLIDING',
      bottomCm: 0,
      heightCm: 200,
    });
    expect(drawing.inside).toEqual([]);
    const [leaf] = drawing.front;
    expect(leaf.tone).toBe('leaf');
    const [x, y] = parse(leaf.points)[0];
    const [holeX, holeY] = parse(drawing.hole)[0];
    expect(x).toBeLessThan(holeX);
    expect(y).toBeGreaterThan(holeY);
  });

  it.each([
    ['DOOR_INTERIOR', 'frame'],
    ['DOOR_ENTRANCE', 'frame'],
    ['BALCONY_BLOCK', 'frame'],
    ['ARCH', 'leaf'],
  ] as const)('gives a floor-level %s a %s threshold', (kind, tone) => {
    const drawing = draw({ kind, bottomCm: 0, heightCm: 210 });
    expect(tones(drawing, 'floorReveal')).toEqual([]);
    expect(drawing.inside[1].tone).toBe(tone);
  });

  it('rounds the top of an arch and hangs no door in it', () => {
    const drawing = draw({ kind: 'ARCH', bottomCm: 0, heightCm: 210 });
    const outline = parse(drawing.hole);
    expect(outline.length).toBeGreaterThan(20);
    expect(tones(drawing, 'leaf')).toHaveLength(1);
    expect(tones(drawing, 'void')).toHaveLength(1);
  });

  it('splits a balcony block into a door and a window with a parapet', () => {
    const drawing = draw({
      kind: 'BALCONY_BLOCK',
      bottomCm: 0,
      widthCm: 180,
      heightCm: 210,
    });
    expect(tones(drawing, 'frame')).toHaveLength(4);
    expect(tones(drawing, 'glass')).toHaveLength(2);
    expect(tones(drawing, 'handle')).toHaveLength(1);
    expect(tones(drawing, 'slab')).toHaveLength(3);
  });

  it.each([
    ['bedroom', makeBedroomLayout(), 400, 350],
    ['living room', makeLivingRoomLayout(), 500, 400],
  ])(
    'keeps the %s openings off the dimension lines and labels',
    (_, layout, lengthCm, widthCm) => {
      const size = { lengthCm, widthCm, heightCm: 270 };
      const { openings, wallThicknessCm } = sceneElements(layout);
      const drawings = drawOpenings(size, openings, wallThicknessCm);
      const geometry = computeGeometry(lengthCm, widthCm, 270);
      const segments = geometry.dimensionPaths.flatMap((path) => {
        const match = path.match(/^M(\S+) (\S+)L(\S+) (\S+)$/);
        if (!match) return [];
        const [, x1, y1, x2, y2] = match.map(Number);
        return [[[x1, y1] as Point, [x2, y2] as Point] as const];
      });
      const labels = [geometry.width, geometry.length, geometry.height];
      expect(drawings.length).toBeGreaterThan(1);
      for (const drawing of drawings) {
        const box = bounds(
          [...drawing.front.map((shape) => shape.points), drawing.hole].flatMap(
            parse,
          ),
        );
        for (const [from, to] of segments) {
          expect(crossesBox(from, to, box)).toBe(false);
        }
        for (const { x, y } of labels) {
          const label: Box = {
            center: [x, y],
            half: [LABEL_HALF_WIDTH, LABEL_HALF_HEIGHT],
          };
          expect(overlaps(label, box)).toBe(false);
        }
      }
    },
  );
});

describe('drawSkirting', () => {
  it('draws a strip for each visible run and leaves the gaps', () => {
    const strips = drawSkirting(room, {
      heightCm: 10,
      runs: [
        { wall: 'B', fromCm: 0, toCm: 100 },
        { wall: 'B', fromCm: 200, toCm: 900 },
        { wall: 'C', fromCm: 0, toCm: 350 },
      ],
    });
    expect(strips.map((strip) => strip.points)).toEqual([
      '0,0 22.5,13 22.5,10.4 0,-2.6',
      '45,26 90.1,52 90.1,49.4 45,23.4',
    ]);
  });
});
