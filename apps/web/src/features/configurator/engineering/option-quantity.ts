import type { PricingData } from '@roomwise/calc-engine';
import { roomQuantitiesOf } from '@/lib/draft/room-quantities';
import type { DraftOption, DraftRoom } from '@/lib/draft/schema';
import {
  allowedRoomIds,
  type OptionScope,
  type RoomOptionLike,
  roomOptionsFor,
} from '@/lib/engine/room-options';
import type { ApartmentOption } from './apartment-options';

type PricedOption = PricingData['options'][number];

export type QuantityBounds = { min: number; max: number | undefined };

export function optionQuantityId(optionId: string, roomClientId?: string) {
  const id = `option-quantity-${optionId}`;
  return roomClientId === undefined ? id : `${id}-${roomClientId}`;
}

export function quantityBounds(
  option: Pick<PricedOption, 'minQuantity' | 'maxQuantity'>,
): QuantityBounds {
  return {
    min: option.minQuantity ?? 1,
    max: option.maxQuantity ?? undefined,
  };
}

export function roomQuantityBounds(
  bounds: QuantityBounds,
  quantities: Readonly<Record<string, number>>,
  roomClientId: string,
): QuantityBounds {
  const others = Object.entries(quantities).reduce(
    (sum, [id, quantity]) => (id === roomClientId ? sum : sum + quantity),
    0,
  );
  return {
    min: Math.max(1, bounds.min - others),
    max: bounds.max === undefined ? undefined : bounds.max - others,
  };
}

export function isQuantityValid(
  quantity: number | undefined,
  bounds: QuantityBounds,
) {
  const value = quantity ?? bounds.min;
  return (
    Number.isInteger(value) &&
    value >= bounds.min &&
    (bounds.max === undefined || value <= bounds.max)
  );
}

export function firstInvalidQuantityId(
  options: readonly Pick<
    ApartmentOption,
    'id' | 'unit' | 'minQuantity' | 'maxQuantity'
  >[],
  chosen: Readonly<Record<string, { quantity?: number }>>,
): string | null {
  const invalid = options.find(
    (option) =>
      option.unit === 'PIECE' &&
      chosen[option.id] !== undefined &&
      !isQuantityValid(chosen[option.id]?.quantity, quantityBounds(option)),
  );
  return invalid ? optionQuantityId(invalid.id) : null;
}

type RoomQuantityOption = RoomOptionLike & {
  id: string;
  minQuantity?: number | null;
  maxQuantity?: number | null;
};

export function firstInvalidRoomQuantity(
  options: readonly RoomQuantityOption[],
  pricingOptions: readonly PricedOption[],
  rooms: readonly DraftRoom[],
  scope: OptionScope,
  chosen: Readonly<Record<string, DraftOption>>,
): { roomClientId: string; fieldId: string } | null {
  for (const room of rooms) {
    for (const option of roomOptionsFor(
      options,
      room.roomTypeCode,
      scope,
      chosen,
    )) {
      if (option.unit !== 'PIECE') {
        continue;
      }
      const quantities = roomQuantitiesOf(
        chosen[option.id],
        allowedRoomIds(option, rooms),
      );
      const quantity = quantities[room.clientId];
      const bounds = quantityBounds(
        pricingOptions.find((item) => item.id === option.id) ?? {
          minQuantity: option.minQuantity ?? null,
          maxQuantity: option.maxQuantity ?? null,
        },
      );
      if (
        quantity !== undefined &&
        !isQuantityValid(
          quantity,
          roomQuantityBounds(bounds, quantities, room.clientId),
        )
      ) {
        return {
          roomClientId: room.clientId,
          fieldId: optionQuantityId(option.id, room.clientId),
        };
      }
    }
  }
  return null;
}
