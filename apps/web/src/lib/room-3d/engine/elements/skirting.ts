import type {
  PlacedOpening,
  Skirting,
  SkirtingRun,
} from '@roomwise/calc-engine';
import { hanging, type Part, type Rect } from './box';

export type SkirtingLevel = 'floor' | 'ceiling';

function trimToCasings(
  { wall, fromMm, toMm }: SkirtingRun,
  openings: readonly PlacedOpening[],
) {
  const casingWidth = (touches: (opening: PlacedOpening) => boolean) =>
    openings.find((opening) => opening.wall === wall && touches(opening))
      ?.casing?.widthMm ?? 0;
  return {
    fromMm:
      fromMm +
      casingWidth(({ offsetMm, widthMm }) => offsetMm + widthMm === fromMm),
    toMm: toMm - casingWidth(({ offsetMm }) => offsetMm === toMm),
  };
}

export function skirtingRun(
  run: SkirtingRun,
  { heightMm, depthMm }: NonNullable<Skirting>,
  level: SkirtingLevel,
  openings: readonly PlacedOpening[],
  wall: Rect,
): Part[] {
  const { fromMm, toMm } =
    level === 'floor' ? trimToCasings(run, openings) : run;
  const height = heightMm / 1000;
  const y0 = level === 'floor' ? wall.y0 : wall.y1 - height;
  return hanging(wall, 'skirting', {
    x0: wall.x0 + fromMm / 1000,
    x1: wall.x0 + toMm / 1000,
    y0,
    y1: y0 + height,
    z0: 0,
    z1: depthMm / 1000,
  });
}
