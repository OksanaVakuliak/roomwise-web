import { roomVariables } from '@roomwise/calc-engine';
import { roomQuantitiesOf, withRoomQuantities } from './room-quantities';
import {
  type DraftOption,
  type DraftRoom,
  type DraftV1,
  MAX_ROOMS_STORED,
  ROOM_NAME_MAX,
} from './schema';
import { disabledSelections, type RoomTypesCatalog } from './style';

export function normalizeRoomName(text: string): string {
  return text.trim().slice(0, ROOM_NAME_MAX);
}

export function roomOrdinal(
  rooms: readonly Pick<DraftRoom, 'clientId' | 'roomTypeCode'>[],
  clientId: string,
): number | null {
  const index = rooms.findIndex((room) => room.clientId === clientId);
  const room = rooms[index];
  if (!room) {
    return null;
  }
  return rooms
    .slice(0, index + 1)
    .filter((candidate) => candidate.roomTypeCode === room.roomTypeCode).length;
}

export function roomDisplayName(
  rooms: readonly DraftRoom[],
  room: DraftRoom,
  typeLabel: string,
): string {
  if (room.name !== null) {
    return room.name;
  }
  return `${typeLabel} ${roomOrdinal(rooms, room.clientId) ?? 1}`;
}

export function roomFloorArea(room: DraftRoom): number | null {
  if (
    room.roomTypeCode === null ||
    room.lengthM === null ||
    room.widthM === null
  ) {
    return null;
  }
  return roomVariables({
    roomTypeCode: room.roomTypeCode,
    lengthM: room.lengthM,
    widthM: room.widthM,
    heightM: room.heightM ?? 0,
    heatedFloor: room.heatedFloor,
  }).floorArea;
}

export type RoomMetrics = {
  floorArea: number;
  perimeter: number;
  wallArea: number;
};

export function roomMetrics(room: DraftRoom): RoomMetrics | null {
  if (
    room.roomTypeCode === null ||
    room.lengthM === null ||
    room.widthM === null ||
    room.heightM === null
  ) {
    return null;
  }
  const { floorArea, perimeter, wallArea } = roomVariables({
    roomTypeCode: room.roomTypeCode,
    lengthM: room.lengthM,
    widthM: room.widthM,
    heightM: room.heightM,
    heatedFloor: room.heatedFloor,
  });
  return { floorArea, perimeter, wallArea };
}

export function createRoom(
  draft: DraftV1,
  clientId: string = crypto.randomUUID(),
  roomTypes?: RoomTypesCatalog,
): DraftRoom {
  const roomTypeCode = 'LIVING_ROOM';
  return {
    clientId,
    roomTypeCode,
    name: null,
    lengthM: null,
    widthM: null,
    heightM: draft.rooms.at(-1)?.heightM ?? null,
    heatedFloor: false,
    selections:
      draft.object.scope === 'PARTIAL' && roomTypes
        ? disabledSelections(roomTypeCode, roomTypes)
        : {},
    elements: null,
  };
}

export function addRoom(draft: DraftV1, room: DraftRoom): DraftV1 {
  if (draft.rooms.length >= MAX_ROOMS_STORED) {
    return draft;
  }
  return { ...draft, rooms: [...draft.rooms, room] };
}

export function renameRoom(
  draft: DraftV1,
  clientId: string,
  name: string,
): DraftV1 {
  const trimmed = normalizeRoomName(name);
  return {
    ...draft,
    rooms: draft.rooms.map((room) =>
      room.clientId === clientId
        ? { ...room, name: trimmed === '' ? null : trimmed }
        : room,
    ),
  };
}

export function needsDeleteConfirm(draft: DraftV1, clientId: string): boolean {
  const room = draft.rooms.find((candidate) => candidate.clientId === clientId);
  if (!room) {
    return false;
  }
  const hasMaterial = Object.values(room.selections).some(
    (selection) => selection.productId !== null,
  );
  const inOption = Object.values(draft.options).some((option) =>
    option.roomClientIds?.includes(clientId),
  );
  return hasMaterial || room.heatedFloor || inOption;
}

export function withRoomClientIds(
  option: DraftOption,
  roomClientIds: string[],
): DraftOption | undefined {
  const { roomClientIds: _, ...rest } = option;
  if (roomClientIds.length > 0) {
    return { ...rest, roomClientIds };
  }
  return rest.quantity === undefined ? undefined : rest;
}

export type OptionMinimum = { id: string; minQuantity: number | null };

export function withoutRoom(
  option: DraftOption,
  clientId: string,
  rooms: readonly Pick<DraftRoom, 'clientId'>[],
  minQuantity: number | null | undefined,
): DraftOption | undefined {
  const { roomClientIds } = option;
  if (!roomClientIds?.includes(clientId)) {
    return option;
  }
  if (option.quantity === undefined) {
    return withRoomClientIds(
      option,
      roomClientIds.filter((id) => id !== clientId),
    );
  }
  const { [clientId]: _, ...others } = roomQuantitiesOf(
    option,
    rooms
      .map((room) => room.clientId)
      .filter((id) => roomClientIds.includes(id)),
  );
  return withRoomQuantities(others, minQuantity ?? undefined);
}

export function removeRoom(
  draft: DraftV1,
  clientId: string,
  minimums: readonly OptionMinimum[] = [],
): DraftV1 {
  const options: Record<string, DraftOption> = {};
  for (const [optionId, option] of Object.entries(draft.options)) {
    const next = withoutRoom(
      option,
      clientId,
      draft.rooms,
      minimums.find(({ id }) => id === optionId)?.minQuantity,
    );
    if (next) {
      options[optionId] = next;
    }
  }
  return {
    ...draft,
    rooms: draft.rooms.filter((room) => room.clientId !== clientId),
    options,
  };
}
