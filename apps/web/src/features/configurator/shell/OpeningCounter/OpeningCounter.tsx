'use client';

import { MAX_ROOM_ELEMENTS, type OpeningKind } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { CountStepper } from '@/components/ui';
import type { EditRefusal } from '@/lib/elements/edit';

export type OpeningCounterProps = {
  kind: OpeningKind;
  name: string;
  count: number;
  refusal?: EditRefusal;
  onCountChange: (kind: OpeningKind, count: number) => void;
};

export function OpeningCounter({
  kind,
  name,
  count,
  refusal,
  onCountChange,
}: OpeningCounterProps) {
  const t = useTranslations('RoomElements');
  const change = useCallback(
    (value: number) => onCountChange(kind, value),
    [kind, onCountChange],
  );

  return (
    <CountStepper
      label={name}
      value={count}
      onValueChange={change}
      decreaseLabel={t('decrease', { name })}
      increaseLabel={t('increase', { name })}
      reason={
        refusal
          ? t(`refusal.${refusal}`, { max: MAX_ROOM_ELEMENTS })
          : undefined
      }
    />
  );
}
