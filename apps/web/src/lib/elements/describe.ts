import type {
  ElementCatalog,
  ElementKind,
  PlacedOpening,
  RoomLayout,
} from '@roomwise/calc-engine';
import type { Locale, useTranslations } from 'next-intl';
import { finishKinds } from '@/lib/room-3d/finishes';
import { BALCONY_PARAPET_MM } from './parapet';

export type Translate = ReturnType<typeof useTranslations<'RoomPreview'>>;

export type ElementNames = readonly Pick<
  ElementCatalog['types'][number],
  'id' | 'kind' | 'name'
>[];

const MIDDLE_TOLERANCE_MM = 20;
const CORNER_DISTANCE_MM = 150;

export const NEIGHBOURS = {
  A: { start: 'D', end: 'B' },
  B: { start: 'A', end: 'C' },
  C: { start: 'B', end: 'D' },
  D: { start: 'C', end: 'A' },
} as const;

export function elementLines(
  layout: RoomLayout,
  names: ElementNames,
  t: Translate,
  locale: Locale,
): string[] {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const cm = (mm: number) => format.format(mm / 10);
  const nameOf = (typeId: string) =>
    names.find((type) => type.id === typeId)?.name[locale];
  const nameOfKind = (kind: ElementKind) =>
    names.find((type) => type.kind === kind)?.name[locale];

  const place = ({ wall, offsetMm, widthMm }: PlacedOpening) => {
    const right = layout.walls[wall].lengthMm - offsetMm - widthMm;
    const wallName = t(`walls.${wall}`);
    if (Math.abs(offsetMm - right) <= MIDDLE_TOLERANCE_MM) {
      return t('elements.middle', { wall: wallName });
    }
    const { start, end } = NEIGHBOURS[wall];
    const next = t(`walls.${offsetMm < right ? start : end}`);
    const values = { wall: wallName, next };
    const nearest = Math.min(offsetMm, right);
    return nearest <= CORNER_DISTANCE_MM
      ? t('elements.corner', values)
      : t('elements.offset', { ...values, distance: cm(nearest) });
  };

  const openings = layout.openings.map((opening) => {
    const line = t('elements.opening', {
      name: nameOf(opening.typeId) ?? '',
      width: cm(opening.widthMm),
      height: cm(opening.heightMm),
      place: place(opening),
    });
    if (opening.kind === 'BALCONY_BLOCK') {
      const parapet = t('elements.parapet', { height: cm(BALCONY_PARAPET_MM) });
      return `${line}, ${parapet}`;
    }
    if (opening.bottomMm === 0) return line;
    const height = t(opening.sill ? 'elements.sill' : 'elements.bottom', {
      height: cm(opening.bottomMm),
    });
    return `${line}, ${height}`;
  });

  const finishes = finishKinds(layout).flatMap((kind) => {
    const skirting =
      kind === 'SKIRTING_FLOOR'
        ? layout.skirting.floor
        : kind === 'SKIRTING_CEILING'
          ? layout.skirting.ceiling
          : null;
    return (skirting ? nameOf(skirting.typeId) : nameOfKind(kind)) ?? [];
  });

  const skipped = layout.skipped.map(({ typeId, reason }) =>
    t('elements.skippedItem', {
      name: nameOf(typeId) ?? '',
      reason: t(`elements.reason.${reason}`),
    }),
  );

  return [
    ...openings,
    ...(finishes.length
      ? [t('elements.finishes', { names: finishes.join(', ') })]
      : []),
    ...(skipped.length
      ? [t('elements.skipped', { items: skipped.join('; ') })]
      : []),
  ];
}
