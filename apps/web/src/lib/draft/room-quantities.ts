import type { DraftOption } from './schema';

function evenly(total: number, roomIds: readonly string[]) {
  const base = Math.floor(total / roomIds.length);
  let rest = total - base * roomIds.length;
  return roomIds.map((id) => {
    const extra = Math.min(1, rest);
    rest -= extra;
    return [id, base + extra] as const;
  });
}

export function roomQuantitiesOf(
  chosen: DraftOption | undefined,
  roomIds: readonly string[],
): Record<string, number> {
  if (chosen === undefined) {
    return {};
  }
  const { roomQuantities } = chosen;
  let entries: (readonly [string, number])[];
  if (roomQuantities) {
    entries = roomIds.map((id) => [id, roomQuantities[id] ?? 0] as const);
  } else {
    const picked = roomIds.filter((id) => chosen.roomClientIds?.includes(id));
    entries = evenly(
      chosen.quantity ?? 1,
      picked.length > 0 ? picked : roomIds,
    );
  }
  return Object.fromEntries(entries.filter(([, quantity]) => quantity > 0));
}

export function withRoomQuantities(
  quantities: Readonly<Record<string, number>>,
): DraftOption | undefined {
  const entries = Object.entries(quantities).filter(
    ([, quantity]) => quantity > 0,
  );
  if (entries.length === 0) {
    return undefined;
  }
  return {
    quantity: entries.reduce((sum, [, quantity]) => sum + quantity, 0),
    roomClientIds: entries.map(([id]) => id),
    roomQuantities: Object.fromEntries(entries),
  };
}
