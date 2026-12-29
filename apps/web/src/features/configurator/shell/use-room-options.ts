'use client';

import { useMemo } from 'react';
import { useEngineering } from '@/lib/api/catalog';
import { roomQuantitiesOf } from '@/lib/draft/room-quantities';
import type { DraftRoom } from '@/lib/draft/schema';
import {
  allowedRoomIds,
  type RoomOptionLike,
  roomOptionsFor,
} from '@/lib/engine/room-options';
import { useDraft } from '@/stores/draft';

type PieceOption = Pick<RoomOptionLike, 'roomTypeCodes' | 'available'> & {
  id: string;
};

export function useRoomOptions(room: DraftRoom) {
  const engineering = useEngineering();
  const options = engineering.data?.options;
  const scope = useDraft((state) => state.object.scope);
  const chosen = useDraft((state) => state.options);
  return useMemo(
    () => roomOptionsFor(options ?? [], room.roomTypeCode, scope, chosen),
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

export function useChosenRoomOptions(room: DraftRoom): ChosenRoomOption[] {
  const available = useRoomOptions(room);
  const chosen = useDraft((state) => state.options);
  const rooms = useDraft((state) => state.rooms);
  return useMemo(
    () =>
      available.flatMap((option): ChosenRoomOption[] => {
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
      }),
    [available, chosen, room.clientId, rooms],
  );
}
