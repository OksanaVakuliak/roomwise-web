import {
  type ElementCatalog,
  elementGroup,
  nearestOffset,
  openingSpans,
  type PlacedOpening,
  type RoomElement,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { type LayoutRoom, roomLayout } from './room-layout';

export type PlaceRefusal = 'NO_SPACE' | 'NO_SIZE';

export type PlaceResult =
  | { ok: true; elements: RoomElement[] }
  | { ok: false; reason: PlaceRefusal };

export type SizeRefusal =
  | { reason: 'NO_SIZE' }
  | { reason: 'OUT_OF_RANGE'; minMm: number; maxMm: number }
  | { reason: 'NO_SPACE'; widestMm: number | null }
  | { reason: 'BLOCKED' }
  | { reason: 'TOO_LOW'; limitMm: number | null };

export type SizeResult =
  | { ok: true; elements: RoomElement[] }
  | ({ ok: false } & SizeRefusal);

type Range = { min: number; max: number };

export type OpeningSizes = {
  widthMm: number;
  heightMm: number;
  bottomMm: number;
  width: Range;
  height: Range;
  maxBottomMm: number | null;
};

type Target = Pick<PlacedOpening, 'wall' | 'offsetMm'>;

type ElementType = ElementCatalog['types'][number];

const noSpace: PlaceResult = { ok: false, reason: 'NO_SPACE' };
const noSize: PlaceResult = { ok: false, reason: 'NO_SIZE' };

export function baseElements(
  { roomTypeCode, elements }: LayoutRoom,
  catalog: ElementCatalog,
): RoomElement[] {
  if (elements) return elements;
  if (roomTypeCode === null) return [];
  return resolveRoomElements({ roomTypeCode, elements }, catalog);
}

export function pinElement(
  element: RoomElement,
  opening: PlacedOpening,
): RoomElement {
  const { wall, offsetMm, bottomMm, widthMm, heightMm, reduced } = opening;
  return {
    ...element,
    placement: { wall, offsetMm, bottomMm },
    ...(reduced && { size: { widthMm, heightMm } }),
  };
}

export function isPinned(elements: RoomElement[] | null): boolean {
  return elements?.some((element) => element.placement) ?? false;
}

export function pinShown(
  elements: RoomElement[],
  openings: PlacedOpening[],
  shouldPin: (element: RoomElement) => boolean = () => true,
): RoomElement[] {
  return elements.map((element) => {
    const shown = openings.find(
      ({ clientId }) => clientId === element.clientId,
    );
    return shown && shouldPin(element) ? pinElement(element, shown) : element;
  });
}

export function pinRoom(
  room: LayoutRoom,
  catalog: ElementCatalog,
): RoomElement[] | null {
  const layout = roomLayout(room, catalog);
  return layout ? pinShown(baseElements(room, catalog), layout.openings) : null;
}

function findOpening(
  room: LayoutRoom,
  clientId: string,
  catalog: ElementCatalog,
) {
  const { lengthM, widthM, heightM } = room;
  const pinned = pinRoom(room, catalog);
  if (!pinned || !lengthM || !widthM || !heightM) return 'NO_SIZE';

  const element = pinned.find((entry) => entry.clientId === clientId);
  const type = catalog.types.find(({ id }) => id === element?.typeId);
  if (!element || !type || elementGroup(type.kind) !== 'OPENING') {
    return 'NO_SPACE';
  }

  const shownIn = (elements: RoomElement[]) =>
    roomLayout({ ...room, elements }, catalog)?.openings.find(
      (opening) => opening.clientId === clientId,
    );
  return {
    pinned,
    element,
    type,
    shownIn,
    shown: shownIn(pinned),
    dimensions: { lengthM, widthM, heightM },
  };
}

function candidateWidths(
  element: RoomElement,
  { widthMm }: ElementType,
  shown: PlacedOpening | undefined,
): number[] {
  if (shown) return [shown.widthMm];
  if (!element.size) return [widthMm.default, widthMm.min];
  const own = Math.max(element.size.widthMm, widthMm.min);
  return [Math.min(own, widthMm.max)];
}

export function moveOpening(
  room: LayoutRoom,
  clientId: string,
  target: Target,
  catalog: ElementCatalog,
  { exact = false }: { exact?: boolean } = {},
): PlaceResult {
  const found = findOpening(room, clientId, catalog);
  if (found === 'NO_SIZE') return noSize;
  if (found === 'NO_SPACE') return noSpace;

  const { pinned, element, type, shownIn, shown, dimensions } = found;
  const spans = openingSpans({
    room: dimensions,
    elements: pinned,
    catalog,
    clientId,
  });
  const [spot] = candidateWidths(element, type, shown).flatMap((widthMm) => {
    const offsetMm = nearestOffset(spans, { ...target, widthMm });
    return offsetMm === null ? [] : [{ offsetMm, widthMm }];
  });
  if (!spot || (exact && spot.offsetMm !== target.offsetMm)) return noSpace;

  const moved: RoomElement = {
    ...element,
    placement: {
      wall: target.wall,
      offsetMm: spot.offsetMm,
      bottomMm: element.placement?.bottomMm ?? shown?.bottomMm ?? type.bottomMm,
    },
  };
  const elements = pinned.map((entry) => (entry === element ? moved : entry));
  const placed = shownIn(elements);
  if (
    !placed ||
    placed.wall !== target.wall ||
    placed.offsetMm !== spot.offsetMm ||
    placed.widthMm !== spot.widthMm
  ) {
    return noSpace;
  }
  return { ok: true, elements: pinShown(elements, [placed]) };
}

export type NudgeResult =
  | { ok: true; elements: RoomElement[] }
  | { ok: false; neighbour: PlacedOpening | null };

export function nudgeOpening(
  room: LayoutRoom,
  clientId: string,
  deltaMm: number,
  catalog: ElementCatalog,
): NudgeResult | null {
  const openings = roomLayout(room, catalog)?.openings ?? [];
  const shown = openings.find((opening) => opening.clientId === clientId);
  if (!shown) return null;

  const { wall, offsetMm } = shown;
  const ahead = (offset: number) => (offset - offsetMm) * Math.sign(deltaMm);
  const result = moveOpening(
    room,
    clientId,
    { wall, offsetMm: offsetMm + deltaMm },
    catalog,
  );
  if (result.ok) {
    const moved = result.elements.find((entry) => entry.clientId === clientId);
    if (ahead(moved?.placement?.offsetMm ?? offsetMm) > 0) return result;
  }
  const [neighbour] = openings
    .filter((other) => other.wall === wall && ahead(other.offsetMm) > 0)
    .sort((a, b) => ahead(a.offsetMm) - ahead(b.offsetMm));
  return { ok: false, neighbour: neighbour ?? null };
}

type FoundOpening = Exclude<ReturnType<typeof findOpening>, string>;

const clamp = (value: number, { min, max }: Range) =>
  Math.min(Math.max(value, min), max);

function wholeCm(mm: number, min: number): number | null {
  const floored = Math.floor(mm / 10) * 10;
  return floored < min ? null : floored;
}

const wholeRange = ({ min, max }: Range): Range => ({
  min: Math.ceil(min / 10) * 10,
  max: Math.floor(max / 10) * 10,
});

function currentSize({ element, type, shown }: FoundOpening) {
  const { widthMm, heightMm } = type;
  return {
    widthMm:
      shown?.widthMm ??
      clamp(element.size?.widthMm ?? widthMm.default, widthMm),
    heightMm:
      shown?.heightMm ??
      clamp(element.size?.heightMm ?? heightMm.default, heightMm),
  };
}

function freeOnWall(
  { pinned, element, shown, dimensions }: FoundOpening,
  catalog: ElementCatalog,
) {
  const { clientId, placement } = element;
  return openingSpans({
    room: dimensions,
    elements: pinned,
    catalog,
    clientId,
  }).filter(
    ({ wall, fromMm, toMm }) =>
      (!placement || wall === placement.wall) &&
      (!shown ||
        (fromMm <= shown.offsetMm && toMm >= shown.offsetMm + shown.widthMm)),
  );
}

const widestOf = (spans: ReturnType<typeof openingSpans>) =>
  Math.max(0, ...spans.map(({ fromMm, toMm }) => toMm - fromMm));

function fittedSize(
  found: FoundOpening,
  bottomMm: number,
  catalog: ElementCatalog,
) {
  const { element, type, shown } = found;
  if (shown || element.size) return currentSize(found);
  const fit = (available: number, range: ElementType['widthMm']) =>
    Math.min(range.default, wholeCm(available, range.min) ?? range.min);
  return {
    widthMm: fit(widestOf(freeOnWall(found, catalog)), type.widthMm),
    heightMm: fit(topLimit(found) - bottomMm, type.heightMm),
  };
}

function currentBottom({ element, type, shown }: FoundOpening): number {
  const own = type.kind === 'WINDOW' ? element.placement?.bottomMm : undefined;
  return shown?.bottomMm ?? own ?? type.bottomMm;
}

function highestBottom(found: FoundOpening): number {
  const { element, type, shown } = found;
  const heightMm =
    shown || element.size ? currentSize(found).heightMm : type.heightMm.min;
  return topLimit(found) - heightMm;
}

function topLimit({ type, dimensions }: FoundOpening): number {
  const ceilingMm = Math.round(dimensions.heightM * 1000);
  return ceilingMm - (type.constraints?.minTopGapMm ?? 0);
}

function sizeRefusal(refusal: SizeRefusal): SizeResult {
  return { ok: false, ...refusal };
}

const noRoomFor = (widestMm: number | null = null) =>
  sizeRefusal({ reason: 'NO_SPACE', widestMm });

function settled(
  { pinned, type, dimensions }: FoundOpening,
  resized: RoomElement,
  catalog: ElementCatalog,
): RoomElement {
  const { placement, clientId } = resized;
  if (!placement) return resized;
  const spans = openingSpans({
    room: dimensions,
    elements: pinned,
    catalog,
    clientId,
  });
  const [offsetMm] = candidateWidths(resized, type, undefined).flatMap(
    (widthMm) => nearestOffset(spans, { ...placement, widthMm }) ?? [],
  );
  return offsetMm === undefined
    ? resized
    : { ...resized, placement: { ...placement, offsetMm } };
}

function applyResized(
  room: LayoutRoom,
  found: FoundOpening,
  resized: RoomElement,
  catalog: ElementCatalog,
): SizeResult {
  const { pinned, element, shown } = found;
  const next = shown ? resized : settled(found, resized, catalog);
  const elements = pinned.map((entry) => (entry === element ? next : entry));
  const openingsIn = (set: RoomElement[]) =>
    roomLayout({ ...room, elements: set }, catalog)?.openings ?? [];
  const openings = openingsIn(elements);
  const placeOf = (clientId: string) => {
    const opening = openings.find((entry) => entry.clientId === clientId);
    return opening && `${opening.wall}:${opening.offsetMm}:${opening.widthMm}`;
  };
  const othersStay = openingsIn(pinned).every(
    ({ clientId, wall, offsetMm, widthMm }) =>
      clientId === element.clientId ||
      placeOf(clientId) === `${wall}:${offsetMm}:${widthMm}`,
  );
  const placed = openings.find(({ clientId }) => clientId === next.clientId);
  if (!othersStay || (shown && placed?.offsetMm !== next.placement?.offsetMm)) {
    return sizeRefusal({ reason: 'BLOCKED' });
  }
  return { ok: true, elements: pinShown(elements, placed ? [placed] : []) };
}

function resizeWidth(
  room: LayoutRoom,
  found: FoundOpening,
  widthMm: number,
  catalog: ElementCatalog,
): SizeResult {
  const { element, type, shown } = found;
  const { placement } = element;
  const current = currentSize(found);
  const spans = freeOnWall(found, catalog);
  const widest = widestOf(spans);
  const refuse = () =>
    noRoomFor(wholeCm(Math.min(widest, type.widthMm.max), type.widthMm.min));
  if (widthMm > widest) return refuse();

  const size = {
    ...fittedSize(found, currentBottom(found), catalog),
    widthMm,
  };
  const resized = { ...element, size };
  if (!placement) return applyResized(room, found, resized, catalog);

  const middle = (shown?.offsetMm ?? placement.offsetMm) + current.widthMm / 2;
  const offsetMm = nearestOffset(spans, {
    wall: placement.wall,
    offsetMm: Math.round(middle - widthMm / 2),
    widthMm,
  });
  if (offsetMm === null) return refuse();
  return applyResized(
    room,
    found,
    { ...resized, placement: { ...placement, offsetMm } },
    catalog,
  );
}

function resizeHeight(
  room: LayoutRoom,
  found: FoundOpening,
  heightMm: number,
  catalog: ElementCatalog,
): SizeResult {
  const { element, type } = found;
  const available = topLimit(found) - currentBottom(found);
  if (heightMm > available) {
    return sizeRefusal({
      reason: 'TOO_LOW',
      limitMm: wholeCm(
        Math.min(available, type.heightMm.max),
        type.heightMm.min,
      ),
    });
  }
  const size = {
    ...fittedSize(found, currentBottom(found), catalog),
    heightMm,
  };
  return applyResized(room, found, { ...element, size }, catalog);
}

export function openingSizes(
  room: LayoutRoom,
  clientId: string,
  catalog: ElementCatalog,
): OpeningSizes | null {
  const found = findOpening(room, clientId, catalog);
  if (typeof found === 'string') return null;

  const { element, type } = found;
  const { widthMm, heightMm } = currentSize(found);
  return {
    widthMm,
    heightMm,
    bottomMm: currentBottom(found),
    width: wholeRange(type.widthMm),
    height: wholeRange(type.heightMm),
    maxBottomMm:
      type.kind === 'WINDOW' && element.placement
        ? wholeCm(highestBottom(found), 0)
        : null,
  };
}

export function resizeOpening(
  room: LayoutRoom,
  clientId: string,
  size: { widthMm: number } | { heightMm: number },
  catalog: ElementCatalog,
): SizeResult {
  const found = findOpening(room, clientId, catalog);
  if (found === 'NO_SIZE') return sizeRefusal({ reason: found });
  if (found === 'NO_SPACE') return noRoomFor();

  const [value, range, resize] =
    'widthMm' in size
      ? [size.widthMm, wholeRange(found.type.widthMm), resizeWidth]
      : [size.heightMm, wholeRange(found.type.heightMm), resizeHeight];
  if (value < range.min || value > range.max) {
    return sizeRefusal({
      reason: 'OUT_OF_RANGE',
      minMm: range.min,
      maxMm: range.max,
    });
  }
  return resize(room, found, value, catalog);
}

export function setBottom(
  room: LayoutRoom,
  clientId: string,
  bottomMm: number,
  catalog: ElementCatalog,
): SizeResult {
  const found = findOpening(room, clientId, catalog);
  if (found === 'NO_SIZE') return sizeRefusal({ reason: found });
  if (found === 'NO_SPACE') return noRoomFor();

  const { element, type, shown } = found;
  const { placement } = element;
  if (type.kind !== 'WINDOW' || !placement) return noRoomFor();

  const highest = highestBottom(found);
  if (bottomMm < 0 || bottomMm > highest) {
    return sizeRefusal({ reason: 'TOO_LOW', limitMm: wholeCm(highest, 0) });
  }
  const fitted = fittedSize(found, bottomMm, catalog);
  const current = currentSize(found);
  const shrinks =
    fitted.widthMm < current.widthMm || fitted.heightMm < current.heightMm;
  const size = !shown && shrinks ? { size: fitted } : {};
  return applyResized(
    room,
    found,
    { ...element, ...size, placement: { ...placement, bottomMm } },
    catalog,
  );
}
