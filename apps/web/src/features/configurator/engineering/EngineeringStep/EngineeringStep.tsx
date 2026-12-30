'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ErrorState, ZoneSkeleton } from '@/components/system';
import { useEngineering, useRoomTypes } from '@/lib/api/catalog';
import { roomDisplayName } from '@/lib/draft/rooms';
import type { DraftRoom } from '@/lib/draft/schema';
import { withAvailability } from '@/lib/engine/room-options';
import { useDraft } from '@/stores/draft';
import { checkPricingData, usePricingData } from '@/stores/pricing-data';
import { useStepValidation } from '../../shell/StepValidation/step-validation-context';
import { useRoomPricing } from '../../shell/use-room-pricing';
import { apartmentOptions } from '../apartment-options';
import { OptionList } from '../OptionList/OptionList';
import {
  firstInvalidQuantityId,
  firstInvalidRoomQuantity,
} from '../option-quantity';
import { PackageList } from '../PackageList/PackageList';
import { RoomEngineering } from '../RoomEngineering/RoomEngineering';
import { RoomPicker } from '../RoomPicker/RoomPicker';
import styles from './EngineeringStep.module.css';

export function EngineeringStep() {
  const t = useTranslations('EngineeringStep');
  const rooms = useDraft((state) => state.rooms);
  const roomTypesQuery = useRoomTypes();
  const engineeringQuery = useEngineering();
  const pricing = useRoomPricing();
  const pricingFailed = usePricingData((state) => state.status === 'error');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const roomBlock = useRef<HTMLDivElement>(null);
  const selectRoom = useCallback((roomClientId: string) => {
    const heading = roomBlock.current?.querySelector('h2');
    if (heading) {
      const { top, bottom } = heading.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) {
        heading.scrollIntoView({ block: 'start' });
      }
    }
    setSelectedRoomId(roomClientId);
  }, []);
  const { refetch } = roomTypesQuery;
  const { refetch: refetchEngineering } = engineeringQuery;
  const retry = useCallback(() => {
    void refetch();
    void refetchEngineering();
  }, [refetch, refetchEngineering]);

  const roomTypeItems = roomTypesQuery.data?.items;
  const nameOf = useCallback(
    (room: DraftRoom) =>
      roomDisplayName(
        rooms,
        room,
        roomTypeItems?.find((type) => type.code === room.roomTypeCode)?.name ??
          t('roomFallback'),
      ),
    [rooms, roomTypeItems, t],
  );

  useStepValidation(() => {
    const pricingOptions = usePricingData.getState().data?.options;
    if (!pricingOptions) {
      return null;
    }
    const { options: chosen, object, rooms } = useDraft.getState();
    const texts = engineeringQuery.data?.options;
    const invalid = firstInvalidRoomQuantity(
      withAvailability(texts ?? [], pricingOptions),
      pricingOptions,
      rooms,
      object.scope,
      chosen,
    );
    if (invalid) {
      flushSync(() => setSelectedRoomId(invalid.roomClientId));
      return invalid.fieldId;
    }
    return firstInvalidQuantityId(
      apartmentOptions(
        texts,
        pricingOptions,
        'ADDITIONAL',
        object.scope,
        chosen,
      ),
      chosen,
    );
  });

  if (roomTypesQuery.isError || engineeringQuery.isError) {
    return <ErrorState headingLevel={2} onRetry={retry} />;
  }

  if (!pricing && pricingFailed) {
    return <ErrorState headingLevel={2} onRetry={checkPricingData} />;
  }

  if (!roomTypeItems || !engineeringQuery.data || !pricing) {
    return <ZoneSkeleton kind="engineering" />;
  }

  const activeRoom =
    rooms.find((room) => room.clientId === selectedRoomId) ?? rooms[0];

  return (
    <div className={styles.root}>
      {activeRoom ? (
        <>
          <RoomPicker
            activeRoomId={activeRoom.clientId}
            nameOf={nameOf}
            pricing={pricing}
            onSelect={selectRoom}
          />
          <div ref={roomBlock}>
            <RoomEngineering
              key={activeRoom.clientId}
              room={activeRoom}
              name={nameOf(activeRoom)}
              pricing={pricing}
            />
          </div>
        </>
      ) : null}
      <PackageList pricing={pricing} />
      <OptionList
        kind="ENGINEERING"
        title={t('apartmentTitle')}
        pricing={pricing}
      />
      <OptionList
        kind="ADDITIONAL"
        title={t('additionalTitle')}
        pricing={pricing}
      />
    </div>
  );
}
