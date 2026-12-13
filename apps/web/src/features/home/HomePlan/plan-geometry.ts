import type { PlanLayout, PlanOpening, PlanRoom } from './plan-layout';

const EPSILON = 1e-9;

export type PlanRoomGeometry = {
  id: string;
  floor: PlanRoom['floor'];
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  plateWidth: number;
};

export type PlanWallGeometry = { d: string; exterior: boolean };

export type PlanGeometry = {
  viewBox: string;
  detail: number;
  rooms: PlanRoomGeometry[];
  walls: PlanWallGeometry[];
  doors: string[];
  windows: string[];
  dimensions: {
    topLine: string;
    topTicks: string;
    leftLine: string;
    leftTicks: string;
    topLabel: { x: number; y: number };
    leftLabel: { x: number; y: number };
  };
};

export function fixed(value: number): string {
  return String(+value.toFixed(2));
}

function isExterior(opening: PlanOpening, width: number, height: number) {
  return opening.axis === 'h'
    ? opening.at === 0 || opening.at === height
    : opening.at === 0 || opening.at === width;
}

function perimeterRange(
  opening: PlanOpening,
  width: number,
  height: number,
): [number, number] {
  const { axis, at, from } = opening;
  const to = from + opening.width;
  if (axis === 'h' && at === 0) {
    return [from, to];
  }
  if (axis === 'v' && at === width) {
    return [width + from, width + to];
  }
  if (axis === 'h') {
    return [width + height + (width - to), width + height + (width - from)];
  }
  return [
    2 * width + height + (height - to),
    2 * width + height + (height - from),
  ];
}

function perimeterPoint(
  t: number,
  width: number,
  height: number,
): [number, number] {
  if (t <= width) {
    return [t, 0];
  }
  if (t <= width + height) {
    return [width, t - width];
  }
  if (t <= 2 * width + height) {
    return [width - (t - width - height), height];
  }
  return [0, height - (t - 2 * width - height)];
}

export function buildPlanGeometry(layout: PlanLayout): PlanGeometry {
  const { width: W, height: H, view } = layout;
  const detail = view.detail ?? 1;
  const px = (meters: number) => view.originX + view.scale * meters;
  const py = (meters: number) => view.originY + view.scale * meters;

  const rooms = layout.rooms.map((room) => {
    const x = px(room.x);
    const y = py(room.y);
    const width = room.w * view.scale;
    const height = room.h * view.scale;
    return {
      id: room.id,
      floor: room.floor,
      x,
      y,
      width,
      height,
      centerX: room.labelX === undefined ? x + width / 2 : px(room.labelX),
      centerY: room.labelY === undefined ? y + height / 2 : py(room.labelY),
      plateWidth: room.plateWidth ?? 0,
    };
  });

  const interiorOpenings = layout.openings.filter(
    (opening) => !isExterior(opening, W, H),
  );
  const cutLine = ([x1, y1, x2, y2]: readonly [
    number,
    number,
    number,
    number,
  ]): string[] => {
    const horizontal = y1 === y2;
    const fixedAt = horizontal ? y1 : x1;
    const lo = horizontal ? x1 : y1;
    const hi = horizontal ? x2 : y2;
    const cuts = interiorOpenings
      .filter(
        (opening) =>
          opening.axis === (horizontal ? 'h' : 'v') &&
          opening.at === fixedAt &&
          opening.from >= lo - EPSILON &&
          opening.from + opening.width <= hi + EPSILON,
      )
      .sort((a, b) => a.from - b.from);
    const pieces: [number, number][] = [];
    let cursor = lo;
    for (const cut of cuts) {
      if (cut.from > cursor) {
        pieces.push([cursor, cut.from]);
      }
      cursor = cut.from + cut.width;
    }
    if (cursor < hi) {
      pieces.push([cursor, hi]);
    }
    return pieces.map(([a, b]) =>
      horizontal
        ? `M${fixed(px(a))} ${fixed(py(fixedAt))}H${fixed(px(b))}`
        : `M${fixed(px(fixedAt))} ${fixed(py(a))}V${fixed(py(b))}`,
    );
  };

  const perimeter = 2 * (W + H);
  const corners = [0, W, W + H, 2 * W + H, perimeter];
  const gaps = layout.openings
    .filter((opening) => isExterior(opening, W, H))
    .map((opening) => perimeterRange(opening, W, H))
    .sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let cursor = 0;
  for (const [a, b] of gaps) {
    if (a > cursor) {
      spans.push([cursor, a]);
    }
    cursor = b;
  }
  if (cursor < perimeter) {
    spans.push([cursor, perimeter]);
  }
  const pathOf = (t0: number, t1: number) => {
    const points = [perimeterPoint(t0, W, H)];
    for (const corner of corners) {
      if (corner > t0 + EPSILON && corner < t1 - EPSILON) {
        points.push(perimeterPoint(corner, W, H));
      }
    }
    points.push(perimeterPoint(t1, W, H));
    return points;
  };
  const paths = spans.map(([a, b]) => pathOf(a, b));
  const first = spans[0];
  const last = spans[spans.length - 1];
  if (paths.length > 1 && first[0] === 0 && last[1] === perimeter) {
    const tail = paths.pop();
    const head = paths.shift();
    if (tail && head) {
      paths.push(tail.concat(head.slice(1)));
    }
  }
  const walls: PlanWallGeometry[] = [
    ...paths.map((points) => ({
      d: points
        .map(
          ([x, y], index) =>
            `${index ? 'L' : 'M'}${fixed(px(x))} ${fixed(py(y))}`,
        )
        .join(''),
      exterior: true,
    })),
    ...layout.walls.flatMap((wall) =>
      cutLine(wall).map((d) => ({ d, exterior: false })),
    ),
  ];

  const doors: string[] = [];
  const windows: string[] = [];
  const halfWall = 2.6 * detail;
  for (const opening of layout.openings) {
    const { axis, at, from } = opening;
    const to = from + opening.width;
    if (opening.kind === 'door') {
      const leaf = opening.width * view.scale;
      const swing = opening.swing ?? -1;
      const hingeAt = opening.hinge === 'a' ? from : to;
      const jambAt = opening.hinge === 'a' ? to : from;
      const horizontal = axis === 'h';
      const hx = horizontal ? px(hingeAt) : px(at);
      const hy = horizontal ? py(at) : py(hingeAt);
      const jx = horizontal ? px(jambAt) : px(at);
      const jy = horizontal ? py(at) : py(jambAt);
      const tx = horizontal ? hx : hx + swing * leaf;
      const ty = horizontal ? hy + swing * leaf : hy;
      const cross = (jx - hx) * (ty - hy) - (jy - hy) * (tx - hx);
      doors.push(
        `M${fixed(hx)} ${fixed(hy)}L${fixed(tx)} ${fixed(ty)}M${fixed(jx)} ${fixed(jy)}A${fixed(leaf)} ${fixed(leaf)} 0 0 ${cross > 0 ? 1 : 0} ${fixed(tx)} ${fixed(ty)}`,
      );
    } else if (axis === 'h') {
      const x1 = px(from);
      const x2 = px(to);
      const y = py(at);
      windows.push(
        `M${fixed(x1)} ${fixed(y - halfWall)}H${fixed(x2)}M${fixed(x1)} ${fixed(y + halfWall)}H${fixed(x2)}M${fixed(x1)} ${fixed(y - halfWall)}V${fixed(y + halfWall)}M${fixed(x2)} ${fixed(y - halfWall)}V${fixed(y + halfWall)}`,
      );
    } else {
      const y1 = py(from);
      const y2 = py(to);
      const x = px(at);
      windows.push(
        `M${fixed(x - halfWall)} ${fixed(y1)}V${fixed(y2)}M${fixed(x + halfWall)} ${fixed(y1)}V${fixed(y2)}M${fixed(x - halfWall)} ${fixed(y1)}H${fixed(x + halfWall)}M${fixed(x - halfWall)} ${fixed(y2)}H${fixed(x + halfWall)}`,
      );
    }
  }

  const left = px(0);
  const right = px(W);
  const top = py(0);
  const bottom = py(H);
  const offsetTop = 18 * detail;
  const offsetLeft = 22 * detail;
  const tick = 10 * detail;
  const topY = top - offsetTop;
  const leftX = left - offsetLeft;

  return {
    viewBox: `0 0 ${view.width} ${view.height}`,
    detail,
    rooms,
    walls,
    doors,
    windows,
    dimensions: {
      topLine: `M${fixed(left)} ${fixed(topY)}H${fixed(right)}`,
      topTicks: `M${fixed(left)} ${fixed(topY - tick)}V${fixed(topY + tick)}M${fixed(right)} ${fixed(topY - tick)}V${fixed(topY + tick)}`,
      leftLine: `M${fixed(leftX)} ${fixed(top)}V${fixed(bottom)}`,
      leftTicks: `M${fixed(leftX - tick)} ${fixed(top)}H${fixed(leftX + tick)}M${fixed(leftX - tick)} ${fixed(bottom)}H${fixed(leftX + tick)}`,
      topLabel: { x: (left + right) / 2, y: topY - 6 * detail },
      leftLabel: { x: leftX - 7 * detail, y: (top + bottom) / 2 },
    },
  };
}
