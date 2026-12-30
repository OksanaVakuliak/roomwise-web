'use client';

import { useMemo } from 'react';
import { useEngineering } from '@/lib/api/catalog';
import { roomQuantitiesOf } from '@/lib/draft/room-quantities';
import type { DraftOption, DraftRoom } from '@/lib/draft/schema';
import {
  allowedRoomIds,
  type OptionScope,
  type RoomOptionLike,
  roomOptionsFor,
  withAvailability,
} from '@/lib/engine/room-options';
import { useDraft } from '@/stores/draft';
import { usePricingData } from '@/stores/pricing-data';

type PieceOption = Pick<RoomOptionLike, 'roomTypeCodes' | 'available'> & {
  id: string;
};

type EngineeringText = RoomOptionLike & { id: string; name: string };

export function useEngineeringOptions() {
  const texts = useEngineering().data?.options;
  const priced = usePricingData((state) => state.data?.options);
  return useMemo(
    () => (priced ? withAvailability(texts ?? [], priced) : (texts ?? [])),
    [texts, priced],
  );
}

export function useRoomOptions(room: DraftRoom) {
  const options = useEngineeringOptions();
  const scope = useDraft((state) => state.object.scope);
  const chosen = useDraft((state) => state.options);
  return useMemo(
    () => roomOptionsFor(options, room.roomTypeCode, scope, chosen),
    [options, room.roomTypeCode, scope, chosen],
  );
}

export function usePieceQuantities(option: PieceOption) {
  const rooms = useDraft((state) => state.rooms);
  const chosen = useDraft((state) => state.options[option.id]);
  return useMemo(() => {
    const roomIds = allowedRoomIds(option, rooms);
    return { roomIds, quantities: roomQuantitiesOf(chosen, roomIds) };
  }, [chosen, option, rooms]);
}

export type ChosenRoomOption = {
  id: string;
  name: string;
  piece: { quantity: number; roomIds: string[] } | null;
};

export function chosenRoomOptionsOf(
  texts: readonly EngineeringText[],
  room: DraftRoom,
  rooms: readonly DraftRoom[],
  scope: OptionScope,
  chosen: Readonly<Record<string, DraftOption>>,
): ChosenRoomOption[] {
  return roomOptionsFor(texts, room.roomTypeCode, scope, chosen).flatMap(
    (option): ChosenRoomOption[] => {
      const { id, name } = option;
      if (option.unit !== 'PIECE') {
        return chosen[id]?.roomClientIds?.includes(room.clientId)
          ? [{ id, name, piece: null }]
          : [];
      }
      const roomIds = allowedRoomIds(option, rooms);
      const quantity = roomQuantitiesOf(chosen[id], roomIds)[room.clientId];
      return quantity === undefined
        ? []
        : [{ id, name, piece: { quantity, roomIds } }];
    },
  );
}

export function useChosenRoomOptions(room: DraftRoom): ChosenRoomOption[] {
  const texts = useEngineeringOptions();
  const scope = useDraft((state) => state.object.scope);
  const chosen = useDraft((state) => state.options);
  const rooms = useDraft((state) => state.rooms);
  return useMemo(
    () => chosenRoomOptionsOf(texts, room, rooms, scope, chosen),
    [texts, room, rooms, scope, chosen],
  );
}
