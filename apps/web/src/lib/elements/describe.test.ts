import type { PlacedOpening, RoomLayout } from '@roomwise/calc-engine';
import { createTranslator, type Locale } from 'next-intl';
import { describe, expect, it } from 'vitest';
import {
  elementTypeIds,
  makeBathroomLayout,
  makeBedroomLayout,
  makeElementCatalog,
  makeLivingRoomLayout,
  makeTightRoomLayout,
} from '@/test/fixtures/elements';
import en from '../../../messages/en.json';
import uk from '../../../messages/uk.json';
import { type ElementNames, elementLines, type Translate } from './describe';

const messages = { en, uk };
const { types } = makeElementCatalog();

function lines(
  layout: RoomLayout,
  locale: Locale = 'en',
  names: ElementNames = types,
) {
  const t = createTranslator({
    locale,
    messages: messages[locale],
    namespace: 'RoomPreview',
  }) as unknown as Translate;
  return elementLines(layout, names, t, locale);
}

function withOpenings(...openings: PlacedOpening[]): RoomLayout {
  return {
    ...makeBedroomLayout(),
    openings,
    skirting: { floor: null, ceiling: null },
  };
}

const [door, window] = makeBedroomLayout().openings;
const bare = (opening: PlacedOpening): PlacedOpening => ({
  ...opening,
  casing: null,
  sill: null,
});

describe('elementLines', () => {
  it('describes the bedroom in English', () => {
    expect(lines(makeBedroomLayout())).toEqual([
      'Interior door 80 × 200 cm, on wall A, near the corner with wall D',
      'Window 140 × 150 cm, in the middle of wall B, window sill 85 cm above the floor',
      'Finishes: Floor skirting, Ceiling skirting, Casing, Window sill',
    ]);
  });

  it('describes the bedroom in Ukrainian', () => {
    expect(lines(makeBedroomLayout(), 'uk')).toEqual([
      'Міжкімнатні двері 80 × 200 см, на стіні А, біля кута зі стіною Г',
      'Вікно 140 × 150 см, посередині стіни Б, підвіконня на висоті 85 см',
      'Опорядження: Плінтус підлоговий, Плінтус стельовий, Наличник, Підвіконня',
    ]);
  });

  it.each([
    [600, 'en', 'on wall B, 60 cm from the corner with wall A'],
    [2000, 'en', 'on wall B, 60 cm from the corner with wall C'],
    [600, 'uk', 'на стіні Б, 60 см від кута зі стіною А'],
  ] as const)(
    'measures from the nearest corner at offset %i in %s',
    (offsetMm, locale, place) => {
      const [line] = lines(
        withOpenings(bare({ ...window, offsetMm, bottomMm: 0 })),
        locale,
      );
      expect(line).toContain(place);
    },
  );

  it.each([
    [1310, 'in the middle of wall B'],
    [1311, 'on wall B, 128.9 cm from the corner with wall C'],
    [150, 'on wall B, near the corner with wall A'],
    [151, 'on wall B, 15.1 cm from the corner with wall A'],
  ])('places an opening at offset %i', (offsetMm, place) => {
    const [line] = lines(
      withOpenings(bare({ ...window, offsetMm, bottomMm: 0 })),
    );
    expect(line).toBe(`Window 140 × 150 cm, ${place}`);
  });

  it('prefers the middle over the corner', () => {
    const [line] = lines(
      withOpenings({ ...door, offsetMm: 100, widthMm: 3300 }),
    );
    expect(line).toBe('Interior door 330 × 200 cm, in the middle of wall A');
  });

  it.each([
    ['en', '82.5 × 200.5 cm'],
    ['uk', '82,5 × 200,5 см'],
  ] as const)('formats fractions of a centimetre in %s', (locale, size) => {
    const [line] = lines(
      withOpenings({ ...door, widthMm: 825, heightMm: 2005 }),
      locale,
    );
    expect(line).toContain(size);
  });

  it.each([
    ['en', 'bottom edge 85 cm above the floor'],
    ['uk', 'низ на висоті 85 см'],
  ] as const)(
    'gives the bottom edge of an opening without a sill in %s',
    (locale, height) => {
      const [line] = lines(withOpenings(bare(window)), locale);
      expect(line?.endsWith(`, ${height}`)).toBe(true);
    },
  );

  it.each([
    [
      'en',
      'Balcony door block 150 × 210 cm, on wall C, 30 cm from the corner with wall B, solid part under the window 85 cm high',
    ],
    [
      'uk',
      'Балконний блок 150 × 210 см, на стіні В, 30 см від кута зі стіною Б, глуха частина під вікном заввишки 85 см',
    ],
  ] as const)(
    'gives the solid part height of a balcony block in %s',
    (locale, line) => {
      expect(lines(makeLivingRoomLayout(), locale)).toContain(line);
    },
  );

  it.each([
    ['en', ['D', 'B', 'A', 'C', 'B', 'D', 'C', 'A']],
    ['uk', ['Г', 'Б', 'А', 'В', 'Б', 'Г', 'В', 'А']],
  ] as const)(
    'tells two mirrored openings of a wall apart in %s',
    (locale, neighbours) => {
      const layout = makeBedroomLayout();
      const openings = (['A', 'B', 'C', 'D'] as const).flatMap((wall) =>
        [600, layout.walls[wall].lengthMm - 600 - door.widthMm].map(
          (offsetMm) => bare({ ...door, wall, offsetMm }),
        ),
      );
      const result = lines(withOpenings(...openings), locale);
      expect(result.map((line) => line.at(-1))).toEqual(neighbours);
    },
  );

  it.each([
    ['en', ['A', 'B', 'C', 'D']],
    ['uk', ['А', 'Б', 'В', 'Г']],
  ] as const)('names the walls in %s', (locale, walls) => {
    const result = lines(
      withOpenings(
        ...(['A', 'B', 'C', 'D'] as const).map((wall) => ({ ...door, wall })),
      ),
      locale,
    );
    const named = /(?:on wall|на стіні) (.)/;
    expect(result.slice(0, 4).map((line) => line.match(named)?.[1])).toEqual(
      walls,
    );
  });

  it('lists only the finishes that are present', () => {
    expect(lines(makeBathroomLayout()).at(-1)).toBe('Finishes: Casing');
  });

  it('has no finishes line without finishes', () => {
    expect(lines(withOpenings(bare(door)))).toHaveLength(1);
  });

  it.each([
    [
      'en',
      "Didn't fit: Balcony door block — not enough wall space; Window — the ceiling is too low",
    ],
    [
      'uk',
      'Не вмістилося: Балконний блок — бракує місця на стінах; Вікно — стеля занизька',
    ],
  ] as const)('lists what did not fit in %s', (locale, expected) => {
    const layout = makeTightRoomLayout();
    layout.skipped.push({
      clientId: 'added:WINDOW:2',
      typeId: elementTypeIds.WINDOW,
      kind: 'WINDOW',
      reason: 'TOO_LOW',
    });
    expect(lines(layout, locale).at(-1)).toBe(expected);
  });

  it('takes the casing name of the given room, not of the catalog', () => {
    const wide = types.map((type) =>
      type.kind === 'CASING'
        ? { ...type, id: 'other', name: { uk: 'Широкий', en: 'Wide casing' } }
        : type,
    );
    expect(lines(makeBathroomLayout(), 'en', wide).at(-1)).toBe(
      'Finishes: Wide casing',
    );
  });
});
