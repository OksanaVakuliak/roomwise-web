import type { PlacedOpening } from '@roomwise/calc-engine';
import { balconySide } from './balcony';
import {
  type Bounds,
  hanging,
  type OpeningFrame,
  type Part,
  type Rect,
  recessed,
} from './box';
import { outerDepth } from './window';

const HORN_M = 0.05;

type Seat = Omit<Bounds, 'z1'> & { leftHornM: number };

function windowSeat(
  opening: PlacedOpening,
  frame: OpeningFrame,
  thicknessM: number,
): Seat {
  const { x0, x1, y0, y1 } = frame;
  return {
    x0,
    x1,
    y0,
    y1: Math.min(y0 + thicknessM, y1),
    z0: outerDepth(opening, frame).z1,
    leftHornM: HORN_M,
  };
}

function balconySeat(
  opening: PlacedOpening,
  frame: OpeningFrame,
  thicknessM: number,
): Seat | null {
  const { side, parapetTop, panel } = balconySide(opening, frame);
  if (side.x1 <= side.x0 || parapetTop > frame.y1) return null;
  return {
    x0: side.x0,
    x1: frame.x1,
    y0: parapetTop - thicknessM,
    y1: parapetTop,
    z0: panel.z1,
    leftHornM: 0,
  };
}

export function sill(
  opening: PlacedOpening,
  frame: OpeningFrame,
  wall: Rect,
): Part[] {
  if (!opening.sill) return [];
  const seatOf = opening.kind === 'BALCONY_BLOCK' ? balconySeat : windowSeat;
  const seat = seatOf(opening, frame, opening.sill.thicknessMm / 1000);
  if (!seat || seat.y1 <= seat.y0) return [];
  const { leftHornM, ...slab } = seat;
  return [
    recessed(frame, 'frame', { ...slab, z1: 0 }),
    hanging(wall, 'frame', {
      ...slab,
      x0: slab.x0 - leftHornM,
      x1: slab.x1 + HORN_M,
      z0: 0,
      z1: opening.sill.depthMm / 1000,
    }),
  ].flat();
}
