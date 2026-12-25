import type { PlacedOpening } from '@roomwise/calc-engine';
import { hanging, type OpeningFrame, type Part, type Rect } from './box';

export function casing(
  { casing: size }: PlacedOpening,
  { x0, x1, y0, y1 }: OpeningFrame,
  wall: Rect,
): Part[] {
  if (!size) return [];
  const width = size.widthMm / 1000;
  const depth = { z0: 0, z1: size.depthMm / 1000 };
  const top = y1 + width;
  return [
    hanging(wall, 'frame', { x0: x0 - width, x1: x0, y0, y1, ...depth }),
    hanging(wall, 'frame', { x0: x1, x1: x1 + width, y0, y1, ...depth }),
    hanging(wall, 'frame', {
      x0: x0 - width,
      x1: x1 + width,
      y0: y1,
      y1: top,
      ...depth,
    }),
  ].flat();
}
