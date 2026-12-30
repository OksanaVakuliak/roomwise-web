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
  minQuantity = 0,
): DraftOption | undefined {
  const entries = Object.entries(quantities).filter(
    ([, quantity]) => quantity > 0,
  );
  const [first] = entries;
  if (!first) {
    return undefined;
  }
  const sum = entries.reduce((total, [, quantity]) => total + quantity, 0);
  const quantity = Math.max(sum, minQuantity);
  first[1] += quantity - sum;
  return {
    quantity,
    roomClientIds: entries.map(([id]) => id),
    roomQuantities: Object.fromEntries(entries),
  };
}
