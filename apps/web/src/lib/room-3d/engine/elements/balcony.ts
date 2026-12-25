import type { PlacedOpening } from '@roomwise/calc-engine';
import { BALCONY_PARAPET_MM } from '@/lib/elements/parapet';
import { type OpeningFrame, type Part, pane, recessed, threshold } from './box';
import { insideBars, outerDepth, perimeter, SASH_BAR_M } from './window';

const DOOR_WIDTH_M = 0.7;
const DOOR_PANEL_TOP_M = 0.8;
const PARAPET_TOP_M = BALCONY_PARAPET_MM / 1000;
const MAX_PANEL_RECESS_M = 0.03;
const FANLIGHT_HEIGHT_M = 0.35;
const HANDLE_HEIGHT_ABOVE_M = 1;
const HANDLE_WIDTH_M = 0.03;
const HANDLE_LENGTH_M = 0.12;
const HANDLE_INSET_M = 0.015;
const HANDLE_PROUD_M = 0.02;

export function balconySide(opening: PlacedOpening, frame: OpeningFrame) {
  const depth = outerDepth(opening, frame);
  const recess = Math.min(MAX_PANEL_RECESS_M, (depth.z1 - depth.z0) / 2);
  const panel = { z0: depth.z0, z1: depth.z1 - recess };
  const postX = frame.x0 + Math.min(DOOR_WIDTH_M, (frame.x1 - frame.x0) / 2);
  const side = { x0: postX + SASH_BAR_M, x1: insideBars(frame).x1 };
  const parapetTop = frame.y0 + PARAPET_TOP_M;
  return { depth, panel, postX, side, parapetTop };
}

export function balconyBlock(
  opening: PlacedOpening,
  frame: OpeningFrame,
): Part[] {
  const { depth, panel, postX, side, parapetTop } = balconySide(opening, frame);
  const glassZ = (depth.z0 + depth.z1) / 2;
  const inner = insideBars(frame);
  const door = { x0: inner.x0, x1: postX };
  const doorPanelTop = frame.y0 + DOOR_PANEL_TOP_M;
  const transomTop = inner.y1 - FANLIGHT_HEIGHT_M;
  const transomBottom = transomTop - SASH_BAR_M;
  const handleRight = postX - HANDLE_INSET_M;
  const handleY = frame.y0 + HANDLE_HEIGHT_ABOVE_M;
  return [
    perimeter(frame, depth),
    threshold(frame, 'frame', depth.z1),
    recessed(frame, 'frame', {
      x0: postX,
      x1: side.x0,
      y0: inner.y0,
      y1: inner.y1,
      ...depth,
    }),
    recessed(frame, 'frame', {
      ...door,
      y0: inner.y0,
      y1: doorPanelTop,
      ...panel,
    }),
    pane(frame, { ...door, y0: doorPanelTop, y1: inner.y1 }, glassZ),
    recessed(frame, 'frame', {
      ...side,
      y0: inner.y0,
      y1: parapetTop,
      ...panel,
    }),
    pane(frame, { ...side, y0: parapetTop, y1: transomBottom }, glassZ),
    recessed(frame, 'frame', {
      ...side,
      y0: transomBottom,
      y1: transomTop,
      ...depth,
    }),
    pane(frame, { ...side, y0: transomTop, y1: inner.y1 }, glassZ),
    recessed(frame, 'frame', {
      x0: handleRight - HANDLE_WIDTH_M,
      x1: handleRight,
      y0: handleY - HANDLE_LENGTH_M / 2,
      y1: handleY + HANDLE_LENGTH_M / 2,
      z0: glassZ,
      z1: depth.z1 + HANDLE_PROUD_M,
    }),
  ].flat();
}
