import type { ElementKind, RoomLayout } from '@roomwise/calc-engine';

export function finishKinds(layout: RoomLayout): ElementKind[] {
  const { openings, skirting } = layout;
  const present: [ElementKind, boolean][] = [
    ['SKIRTING_FLOOR', Boolean(skirting.floor?.runs.length)],
    ['SKIRTING_CEILING', Boolean(skirting.ceiling?.runs.length)],
    ['CASING', openings.some(({ casing }) => casing)],
    ['WINDOW_SILL', openings.some(({ sill }) => sill)],
  ];
  return present.filter(([, found]) => found).map(([kind]) => kind);
}

export function layoutFinishes(layout: RoomLayout | null | undefined): string {
  return layout ? finishKinds(layout).join(' ') : '';
}
