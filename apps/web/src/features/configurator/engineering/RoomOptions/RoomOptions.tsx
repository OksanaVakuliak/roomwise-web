'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Stepper, SwitchRow } from '@/components/ui';
import type { DraftRoom } from '@/lib/draft/schema';
import { optionRoomLine } from '@/lib/engine/card-cost';
import { optionUnitPriceCents } from '@/lib/engine/option-price';
import { useDraft } from '@/stores/draft';
import {
  usePieceQuantities,
  useRoomOptions,
} from '../../shell/use-room-options';
import type { RoomPricing } from '../../shell/use-room-pricing';
import {
  isQuantityValid,
  optionQuantityId,
  quantityBounds,
  roomQuantityBounds,
} from '../option-quantity';
import styles from './RoomOptions.module.css';

export type RoomOptionsProps = {
  room: DraftRoom;
  pricing: RoomPricing | null;
};

type RoomCatalogOption = ReturnType<typeof useRoomOptions>[number];

type OptionRowProps = {
  room: DraftRoom;
  pricing: RoomPricing | null;
  optionId: string;
  name: string;
};

function OptionRow({ room, pricing, optionId, name }: OptionRowProps) {
  const toggle = useDraft((state) => state.toggleRoomOption);
  const chosen = useDraft((state) =>
    (state.options[optionId]?.roomClientIds ?? []).includes(room.clientId),
  );
  const change = useCallback(
    () => toggle(optionId, room.clientId),
    [optionId, room.clientId, toggle],
  );
  const line = pricing
    ? optionRoomLine(pricing.context, room.clientId, optionId)
    : null;
  const cost =
    pricing && line?.status === 'OK' ? pricing.formatLine(line) : undefined;

  return (
    <li>
      <SwitchRow
        title={name}
        description={cost}
        checked={chosen}
        onCheckedChange={change}
      />
    </li>
  );
}

type PieceRowProps = {
  room: DraftRoom;
  pricing: RoomPricing | null;
  option: RoomCatalogOption;
};

function PieceRow({ room, pricing, option }: PieceRowProps) {
  const t = useTranslations('RoomOptions');
  const tOption = useTranslations('OptionList');
  const setQuantity = useDraft((state) => state.setRoomOptionQuantity);
  const { roomIds, quantities } = usePieceQuantities(option);
  const { clientId } = room;
  const priced = pricing?.pricing.options.find((item) => item.id === option.id);
  const total = quantityBounds(priced ?? option);
  const bounds = roomQuantityBounds(total, quantities, clientId);
  const quantity = quantities[clientId];
  const on = quantity !== undefined;
  const reached = !on && bounds.max !== undefined && bounds.max < bounds.min;

  const handleToggle = useCallback(
    (next: boolean) =>
      setQuantity(
        option.id,
        clientId,
        next ? bounds.min : 0,
        roomIds,
        total.min,
      ),
    [bounds.min, clientId, option.id, roomIds, setQuantity, total.min],
  );
  const handleQuantity = useCallback(
    (value: number) =>
      setQuantity(option.id, clientId, Math.round(value), roomIds),
    [clientId, option.id, roomIds, setQuantity],
  );

  const valid = on && isQuantityValid(quantity, bounds);
  const line =
    pricing && valid
      ? optionRoomLine(pricing.context, clientId, option.id, quantity)
      : null;
  const unitCents =
    pricing && priced
      ? optionUnitPriceCents(priced, pricing.pricing.coefficients)
      : null;
  const cost =
    pricing && line?.status === 'OK'
      ? pricing.formatLine(line)
      : pricing && unitCents !== null
        ? tOption('price.PIECE', {
            price: pricing.formatUnitPrice(unitCents),
          })
        : tOption('price.UNKNOWN');
  const description = reached
    ? t('limitReached', { max: total.max ?? 0 })
    : tOption('priced', { description: option.description, cost });
  const error =
    !on || valid
      ? undefined
      : bounds.max === undefined
        ? tOption('quantityMin', { min: bounds.min })
        : tOption('quantityRange', { min: bounds.min, max: bounds.max });

  return (
    <li className={styles.item}>
      <SwitchRow
        title={option.name}
        description={description}
        checked={on}
        onCheckedChange={handleToggle}
        disabled={reached}
      />
      {on ? (
        <Stepper
          id={optionQuantityId(option.id, clientId)}
          className={styles.quantity}
          label={tOption('quantity')}
          aria-label={tOption('quantityOf', { name: option.name })}
          unit={tOption('unit')}
          decrementLabel={tOption('decrement', { name: option.name })}
          incrementLabel={tOption('increment', { name: option.name })}
          value={quantity}
          min={bounds.min}
          max={bounds.max}
          onValueChange={handleQuantity}
          error={error}
        />
      ) : null}
    </li>
  );
}

export function RoomOptions({ room, pricing }: RoomOptionsProps) {
  const options = useRoomOptions(room);

  if (options.length === 0) {
    return null;
  }

  return (
    <ul className={styles.list}>
      {options.map((option) =>
        option.unit === 'PIECE' ? (
          <PieceRow
            key={option.id}
            room={room}
            pricing={pricing}
            option={option}
          />
        ) : (
          <OptionRow
            key={option.id}
            room={room}
            pricing={pricing}
            optionId={option.id}
            name={option.name}
          />
        ),
      )}
    </ul>
  );
}
