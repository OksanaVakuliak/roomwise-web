import {
  type ElementCatalog,
  layoutRoom,
  type RoomLayout,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { useMemo } from 'react';
import { useElementCatalog } from '@/lib/api/elements';
import type { DraftRoom } from '@/lib/draft/schema';

export type LayoutRoom = Pick<
  DraftRoom,
  'roomTypeCode' | 'lengthM' | 'widthM' | 'heightM' | 'elements'
>;

export function roomLayout(
  room: LayoutRoom,
  catalog: ElementCatalog | undefined,
): RoomLayout | null {
  const { roomTypeCode, lengthM, widthM, heightM, elements } = room;
  if (!catalog || roomTypeCode === null || !lengthM || !widthM || !heightM) {
    return null;
  }
  return layoutRoom({
    room: { lengthM, widthM, heightM },
    elements: resolveRoomElements({ roomTypeCode, elements }, catalog),
    catalog,
  });
}

export function roomElementTypes(
  room: Pick<LayoutRoom, 'roomTypeCode' | 'elements'>,
  catalog: ElementCatalog | undefined,
): ElementCatalog['types'] {
  const { roomTypeCode, elements } = room;
  if (!catalog || roomTypeCode === null) return [];
  return resolveRoomElements({ roomTypeCode, elements }, catalog).flatMap(
    ({ typeId }) => catalog.types.find(({ id }) => id === typeId) ?? [],
  );
}

export function useRoomElementTypes(
  room: Pick<LayoutRoom, 'roomTypeCode' | 'elements'>,
): ElementCatalog['types'] {
  const { data: catalog } = useElementCatalog();
  const { roomTypeCode, elements } = room;
  return useMemo(
    () => roomElementTypes({ roomTypeCode, elements }, catalog),
    [roomTypeCode, elements, catalog],
  );
}

export function useRoomLayout(room: LayoutRoom): RoomLayout | null {
  const { data: catalog } = useElementCatalog();
  const { roomTypeCode, lengthM, widthM, heightM, elements } = room;
  return useMemo(
    () =>
      roomLayout({ roomTypeCode, lengthM, widthM, heightM, elements }, catalog),
    [roomTypeCode, lengthM, widthM, heightM, elements, catalog],
  );
}
