import type { PlacedOpening } from '@roomwise/calc-engine';
import {
  hanging,
  type OpeningFrame,
  type Part,
  type Rect,
  recessed,
  threshold,
} from './box';

const FRAME_WIDTH_M = 0.05;
const FRAME_PROUD_M = 0.01;
const THRESHOLD_HEIGHT_M = 0.015;
const HANDLE_HEIGHT_ABOVE_M = 1;
const HANDLE_REACH_M = 0.05;
const HANDLE_INSET_M = 0.03;
const LEVER_LENGTH_M = 0.12;
const LEVER_THICKNESS_M = 0.025;
const PULL_LENGTH_M = 0.4;
const PULL_WIDTH_M = 0.03;
const PULL_REACH_M = 0.02;
const RAIL_HEIGHT_M = 0.06;
const RAIL_PROUD_M = 0.01;

type Handle = (frame: OpeningFrame) => Rect;

function lever({ x1, y0 }: OpeningFrame): Rect {
  const right = x1 - FRAME_WIDTH_M - HANDLE_INSET_M;
  const centre = y0 + HANDLE_HEIGHT_ABOVE_M;
  return {
    x0: right - LEVER_LENGTH_M,
    x1: right,
    y0: centre - LEVER_THICKNESS_M / 2,
    y1: centre + LEVER_THICKNESS_M / 2,
  };
}

function pull({ x1, y0 }: OpeningFrame): Rect {
  const right = x1 - FRAME_WIDTH_M - HANDLE_INSET_M;
  const centre = y0 + HANDLE_HEIGHT_ABOVE_M;
  return {
    x0: right - PULL_WIDTH_M,
    x1: right,
    y0: centre - PULL_LENGTH_M / 2,
    y1: centre + PULL_LENGTH_M / 2,
  };
}

function hingedDoor(
  opening: PlacedOpening,
  frame: OpeningFrame,
  handle: Handle,
): Part[] {
  const { x0, x1, y0, y1, thicknessM } = frame;
  const depth = Math.min(opening.depthMm / 1000, thicknessM);
  const z1 = -(thicknessM - depth) / 2;
  const z0 = z1 - depth;
  const jamb = { z0, z1: Math.min(z1 + FRAME_PROUD_M, 0) };
  const inner = { x0: x0 + FRAME_WIDTH_M, x1: x1 - FRAME_WIDTH_M };
  const top = y1 - FRAME_WIDTH_M;
  const sill = y0 + THRESHOLD_HEIGHT_M;
  return [
    recessed(frame, 'frame', { x0, x1: inner.x0, y0, y1, ...jamb }),
    recessed(frame, 'frame', { x0: inner.x1, x1, y0, y1, ...jamb }),
    recessed(frame, 'frame', { ...inner, y0: top, y1, ...jamb }),
    recessed(frame, 'frame', { ...inner, y0, y1: sill, ...jamb }),
    threshold(frame, 'frame', jamb.z1),
    recessed(frame, 'leaf', { ...inner, y0: sill, y1: top, z0, z1 }),
    recessed(frame, 'frame', {
      ...handle(frame),
      z0: z1,
      z1: z1 + HANDLE_REACH_M,
    }),
  ].flat();
}

export function interiorDoor(
  opening: PlacedOpening,
  frame: OpeningFrame,
): Part[] {
  return hingedDoor(opening, frame, lever);
}

export function entranceDoor(
  opening: PlacedOpening,
  frame: OpeningFrame,
): Part[] {
  return hingedDoor(opening, frame, pull);
}

export function slidingDoor(
  opening: PlacedOpening,
  frame: OpeningFrame,
): Part[] {
  const { x0, x1, y0, y1, thicknessM } = frame;
  const depth = Math.min(opening.depthMm / 1000, thicknessM);
  const z0 = 0;
  const z1 = depth;
  const rail = y1 - RAIL_HEIGHT_M;
  return [
    hanging(frame, 'leaf', { x0, x1, y0, y1: rail, z0, z1 }),
    hanging(frame, 'frame', {
      x0,
      x1,
      y0: rail,
      y1,
      z0,
      z1: z1 + RAIL_PROUD_M,
    }),
    hanging(frame, 'frame', { ...pull(frame), z0: z1, z1: z1 + PULL_REACH_M }),
  ].flat();
}
