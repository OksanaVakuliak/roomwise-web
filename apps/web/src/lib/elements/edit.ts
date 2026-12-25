import {
  type ElementCatalog,
  type ElementKind,
  elementGroup,
  MAX_ROOM_ELEMENTS,
  type OpeningKind,
  type RoomElement,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { type LayoutRoom, roomLayout } from './room-layout';

export type EditRefusal = 'NO_SPACE' | 'TOO_LOW' | 'NO_SIZE' | 'LIMIT';

export type EditResult =
  | { ok: true; elements: RoomElement[] }
  | { ok: false; reason: EditRefusal };

export type FinishKind = Exclude<ElementKind, OpeningKind>;

function baseElements(
  { roomTypeCode, elements }: LayoutRoom,
  catalog: ElementCatalog,
): RoomElement[] {
  if (elements) return elements;
  if (roomTypeCode === null) return [];
  return resolveRoomElements({ roomTypeCode, elements }, catalog);
}

function ofKind(
  elements: RoomElement[],
  kind: ElementKind,
  catalog: ElementCatalog,
): RoomElement[] {
  const typeIds = new Set(
    catalog.types.flatMap((type) => (type.kind === kind ? [type.id] : [])),
  );
  return elements.filter(({ typeId }) => typeIds.has(typeId));
}

function nextClientId(elements: RoomElement[], kind: ElementKind): string {
  const used = new Set(elements.map(({ clientId }) => clientId));
  let n = 1;
  while (used.has(`added:${kind}:${n}`)) n += 1;
  return `added:${kind}:${n}`;
}

export function elementsOfKind(
  room: LayoutRoom,
  kind: ElementKind,
  catalog: ElementCatalog,
): RoomElement[] {
  return ofKind(baseElements(room, catalog), kind, catalog);
}

export function addElement(
  room: LayoutRoom,
  kind: ElementKind,
  catalog: ElementCatalog,
): EditResult {
  const base = baseElements(room, catalog);
  const type = catalog.types.find((candidate) => candidate.kind === kind);
  if (!type) return { ok: true, elements: base };
  if (base.length >= MAX_ROOM_ELEMENTS) return { ok: false, reason: 'LIMIT' };

  const clientId = nextClientId(base, kind);
  const elements: RoomElement[] = [
    ...base,
    { clientId, typeId: type.id, origin: 'ADDED' },
  ];
  if (elementGroup(kind) === 'FINISH') return { ok: true, elements };

  const layout = roomLayout({ ...room, elements }, catalog);
  if (!layout) return { ok: false, reason: 'NO_SIZE' };
  const refused = layout.skipped.find((entry) => entry.clientId === clientId);
  return refused
    ? { ok: false, reason: refused.reason }
    : { ok: true, elements };
}

export function removeElement(
  room: LayoutRoom,
  clientId: string,
  catalog: ElementCatalog,
): RoomElement[] {
  return baseElements(room, catalog).filter(
    (element) => element.clientId !== clientId,
  );
}

export function setOpeningCount(
  room: LayoutRoom,
  kind: OpeningKind,
  count: number,
  catalog: ElementCatalog,
): EditResult {
  let elements = baseElements(room, catalog);
  const current = ofKind(elements, kind, catalog);
  const target = Math.max(count, 0);

  if (target < current.length) {
    const removed = new Set(current.slice(target));
    return {
      ok: true,
      elements: elements.filter((element) => !removed.has(element)),
    };
  }

  for (let added = current.length; added < target; added += 1) {
    const result = addElement({ ...room, elements }, kind, catalog);
    if (!result.ok) return result;
    if (result.elements.length === elements.length) break;
    elements = result.elements;
  }
  return { ok: true, elements };
}

export function toggleFinish(
  room: LayoutRoom,
  kind: FinishKind,
  on: boolean,
  catalog: ElementCatalog,
): EditResult {
  const base = baseElements(room, catalog);
  const current = new Set(ofKind(base, kind, catalog));
  if (!on) {
    return {
      ok: true,
      elements: base.filter((element) => !current.has(element)),
    };
  }
  return current.size > 0
    ? { ok: true, elements: base }
    : addElement(room, kind, catalog);
}
