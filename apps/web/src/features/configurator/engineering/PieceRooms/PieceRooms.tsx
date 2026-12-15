'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useId } from 'react';
import { SwitchRow } from '@/components/ui';
import { useRoomTypes } from '@/lib/api/catalog';
import { roomDisplayName } from '@/lib/draft/rooms';
import type { DraftRoom } from '@/lib/draft/schema';
import { isOptionAllowedForRoom } from '@/lib/engine/room-options';
import { useDraft } from '@/stores/draft';
import type { ApartmentOption } from '../apartment-options';
import { quantityBounds } from '../option-quantity';
import styles from './PieceRooms.module.css';

export type PieceRoomsProps = {
  option: ApartmentOption;
};

type RoomRowProps = {
  optionId: string;
  minQuantity: number;
  room: DraftRoom;
  name: string;
};

function RoomRow({ optionId, minQuantity, room, name }: RoomRowProps) {
  const toggle = useDraft((state) => state.toggleRoomOption);
  const checked = useDraft((state) =>
    (state.options[optionId]?.roomClientIds ?? []).includes(room.clientId),
  );
  const change = useCallback(
    () => toggle(optionId, room.clientId, minQuantity),
    [optionId, minQuantity, room.clientId, toggle],
  );

  return (
    <li>
      <SwitchRow title={name} checked={checked} onCheckedChange={change} />
    </li>
  );
}

export function PieceRooms({ option }: PieceRoomsProps) {
  const t = useTranslations('PieceRooms');
  const titleId = useId();
  const rooms = useDraft((state) => state.rooms);
  const roomTypes = useRoomTypes().data?.items;
  const allowed = rooms.filter(
    (room) =>
      room.roomTypeCode !== null &&
      isOptionAllowedForRoom(option, room.roomTypeCode),
  );

  if (allowed.length === 0) {
    return null;
  }

  return (
    <div className={styles.root} role="group" aria-labelledby={titleId}>
      <p id={titleId} className={styles.title}>
        {t('title')}
      </p>
      <ul className={styles.list}>
        {allowed.map((room) => (
          <RoomRow
            key={room.clientId}
            optionId={option.id}
            minQuantity={quantityBounds(option).min}
            room={room}
            name={roomDisplayName(
              rooms,
              room,
              roomTypes?.find((type) => type.code === room.roomTypeCode)
                ?.name ?? t('roomFallback'),
            )}
          />
        ))}
      </ul>
    </div>
  );
}
