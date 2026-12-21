import type { RoomLayout } from '@roomwise/calc-engine';

export function layoutFinishes(layout: RoomLayout | null | undefined): string {
  if (!layout) return '';
  const { openings, skirting } = layout;
  const present = {
    SKIRTING_FLOOR: Boolean(skirting.floor?.runs.length),
    SKIRTING_CEILING: Boolean(skirting.ceiling?.runs.length),
    CASING: openings.some(({ casing }) => casing),
    WINDOW_SILL: openings.some(({ sill }) => sill),
  };
  return Object.entries(present)
    .filter(([, found]) => found)
    .map(([kind]) => kind)
    .join(' ');
}
