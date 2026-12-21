import type { PlacedOpening } from '@roomwise/calc-engine';
import { type OpeningFrame, type Part, threshold } from './box';

export function arch(_: PlacedOpening, frame: OpeningFrame): Part[] {
  return threshold(frame, 'leaf', -frame.thicknessM);
}
