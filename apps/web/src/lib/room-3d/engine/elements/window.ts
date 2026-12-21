import type { PlacedOpening } from '@roomwise/calc-engine';
import {
  elementDepth,
  type OpeningFrame,
  type Part,
  pane,
  type Rect,
  recessed,
  threshold,
} from './box';

export const SASH_BAR_M = 0.06;

const ONE_MULLION_FROM_MM = 1000;
const TWO_MULLIONS_FROM_MM = 2000;

export type SashDepth = { z0: number; z1: number };

export function outerDepth(
  opening: PlacedOpening,
  frame: OpeningFrame,
): SashDepth {
  const z0 = -frame.thicknessM;
  return { z0, z1: z0 + elementDepth(opening, frame) };
}

export function perimeter(frame: OpeningFrame, depth: SashDepth): Part[] {
  const { x0, x1, y0, y1 } = frame;
  const inner = { x0: x0 + SASH_BAR_M, x1: x1 - SASH_BAR_M };
  return [
    recessed(frame, 'frame', { x0, x1: inner.x0, y0, y1, ...depth }),
    recessed(frame, 'frame', { x0: inner.x1, x1, y0, y1, ...depth }),
    recessed(frame, 'frame', { ...inner, y0, y1: y0 + SASH_BAR_M, ...depth }),
    recessed(frame, 'frame', { ...inner, y0: y1 - SASH_BAR_M, y1, ...depth }),
  ].flat();
}

export function insideBars({ x0, x1, y0, y1 }: Rect): Rect {
  return {
    x0: x0 + SASH_BAR_M,
    x1: x1 - SASH_BAR_M,
    y0: y0 + SASH_BAR_M,
    y1: y1 - SASH_BAR_M,
  };
}

function mullionCount(widthMm: number): number {
  if (widthMm >= TWO_MULLIONS_FROM_MM) return 2;
  return widthMm >= ONE_MULLION_FROM_MM ? 1 : 0;
}

export function casementWindow(
  opening: PlacedOpening,
  frame: OpeningFrame,
): Part[] {
  const depth = outerDepth(opening, frame);
  const glassZ = (depth.z0 + depth.z1) / 2;
  const inner = insideBars(frame);
  const mullions = mullionCount(opening.widthMm);
  const paneWidth =
    (inner.x1 - inner.x0 - mullions * SASH_BAR_M) / (mullions + 1);
  const panes = Array.from({ length: mullions + 1 }, (_, index) => {
    const x0 = inner.x0 + index * (paneWidth + SASH_BAR_M);
    return { ...inner, x0, x1: x0 + paneWidth };
  });
  return [
    perimeter(frame, depth),
    opening.bottomMm === 0 ? threshold(frame, 'frame', depth.z1) : [],
    ...panes.map((rect) => pane(frame, rect, glassZ)),
    ...panes.slice(1).map(({ x0 }) =>
      recessed(frame, 'frame', {
        ...inner,
        x0: x0 - SASH_BAR_M,
        x1: x0,
        ...depth,
      }),
    ),
  ].flat();
}
