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
  const { lengthM, widthM, heightM } = room;
  const pinned = pinRoom(room, catalog);
  if (!pinned || !lengthM || !widthM || !heightM) return noSize;

  const element = pinned.find((entry) => entry.clientId === clientId);
  const type = catalog.types.find(({ id }) => id === element?.typeId);
  if (!element || !type || elementGroup(type.kind) !== 'OPENING') {
    return noSpace;
  }

  const shownIn = (elements: RoomElement[]) =>
    roomLayout({ ...room, elements }, catalog)?.openings.find(
      (opening) => opening.clientId === clientId,
    );
  const shown = shownIn(pinned);
  const spans = openingSpans({
    room: { lengthM, widthM, heightM },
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
