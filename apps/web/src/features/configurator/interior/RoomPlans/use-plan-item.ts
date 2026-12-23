import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { roomMetrics } from '@/lib/draft/rooms';
import type { DraftRoom } from '@/lib/draft/schema';
import { area } from '@/lib/format';
import type { RoomPlansItemBase } from './RoomPlans';

export function usePlanItem(desktop: boolean) {
  const t = useTranslations('InteriorStep');
  const locale = useLocale();
  const format = useFormatter();

  return useCallback(
    (room: DraftRoom, name: string): RoomPlansItemBase => {
      const floorArea = roomMetrics(room)?.floorArea ?? null;
      const sizes = [room.lengthM, room.widthM]
        .filter((value) => value !== null)
        .map((value) => format.number(value))
        .join(' × ');
      return {
        clientId: room.clientId,
        name:
          desktop && floorArea !== null
            ? `${name}, ${area(floorArea, locale)}`
            : name,
        details: desktop ? `${sizes} ${t('unitM')}` : sizes,
        lengthCm: Math.round((room.lengthM ?? 0) * 100),
        widthCm: Math.round((room.widthM ?? 0) * 100),
      };
    },
    [desktop, format, locale, t],
  );
}
