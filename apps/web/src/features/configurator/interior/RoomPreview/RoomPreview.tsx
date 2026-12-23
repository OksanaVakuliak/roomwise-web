'use client';

import type { DraftRoom } from '@/lib/draft/schema';
import { useRoomElementTypes, useRoomLayout } from '@/lib/elements/room-layout';
import { useRoomSurfaces } from '../use-room-surfaces';
import { RoomPreviewView } from './RoomPreviewView';

export type RoomPreviewProps = {
  room: DraftRoom;
  name: string;
};

export function RoomPreview({ room, name }: RoomPreviewProps) {
  const surfaces = useRoomSurfaces(room);
  const layout = useRoomLayout(room);
  const elementTypes = useRoomElementTypes(room);

  return (
    <RoomPreviewView
      room={room}
      name={name}
      surfaces={surfaces}
      layout={layout}
      elementTypes={elementTypes}
    />
  );
}
