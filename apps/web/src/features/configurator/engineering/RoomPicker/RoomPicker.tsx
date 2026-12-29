'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { createPortal } from 'react-dom';
import { SectionHeader } from '@/components/ui';
import { useEngineering } from '@/lib/api/catalog';
import type { DraftRoom } from '@/lib/draft/schema';
import { isHeatedFloorOffered } from '@/lib/engine/heated-floor';
import { useIsDesktop } from '@/lib/media';
import { useDraft } from '@/stores/draft';
import { RoomPlans } from '../../interior/RoomPlans/RoomPlans';
import { usePlanItem } from '../../interior/RoomPlans/use-plan-item';
import { useShowcaseSlot } from '../../shell/ShowcaseSlot/showcase-slot-context';
import { chosenRoomOptionsOf } from '../../shell/use-room-options';
import type { RoomPricing } from '../../shell/use-room-pricing';
import styles from './RoomPicker.module.css';

export type RoomPickerProps = {
  activeRoomId: string;
  nameOf: (room: DraftRoom) => string;
  pricing: RoomPricing;
  onSelect: (roomClientId: string) => void;
};

export function RoomPicker({
  activeRoomId,
  nameOf,
  pricing,
  onSelect,
}: RoomPickerProps) {
  const t = useTranslations('ObjectStep');
  const tStep = useTranslations('EngineeringStep');
  const headingId = useId();
  const desktop = useIsDesktop();
  const slot = useShowcaseSlot();
  const planItem = usePlanItem(desktop);
  const rooms = useDraft((state) => state.rooms);
  const scope = useDraft((state) => state.object.scope);
  const chosen = useDraft((state) => state.options);
  const texts = useEngineering().data?.options ?? [];

  const items = rooms.map((room) => {
    const item = planItem(room, nameOf(room));
    const heated =
      room.heatedFloor &&
      isHeatedFloorOffered(pricing.pricing.options, room.roomTypeCode);
    const count =
      chosenRoomOptionsOf(texts, room, rooms, scope, chosen).length +
      (heated ? 1 : 0);
    return {
      ...item,
      details:
        count > 0
          ? `${item.details} · ${tStep('chosenCount', { count })}`
          : item.details,
      room,
    };
  });
  const plans = (
    <RoomPlans
      label={t('plan')}
      items={items}
      value={activeRoomId}
      size={desktop ? 'desktop' : 'mobile'}
      wrap={desktop}
      onValueChange={onSelect}
    />
  );

  if (!desktop) {
    return plans;
  }

  return slot
    ? createPortal(
        <section className={styles.root} aria-labelledby={headingId}>
          <SectionHeader
            id={headingId}
            size="desktop"
            title={t('plan')}
            note={t('planCount', { count: rooms.length })}
          />
          {plans}
        </section>,
        slot,
      )
    : null;
}
