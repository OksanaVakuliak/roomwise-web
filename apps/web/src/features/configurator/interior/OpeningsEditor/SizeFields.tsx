'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type {
  OpeningSizes,
  SizeRefusal,
  SizeResult,
} from '@/lib/elements/place';
import { CentimetreField } from './CentimetreField';
import styles from './OpeningsEditor.module.css';
import { useCentimetres } from './use-centimetres';

type Dimension = 'width' | 'height' | 'bottom';

export type SizeFieldsProps = {
  clientId: string;
  wall: string | null;
  offsetMm: number;
  sizes: OpeningSizes;
  hasBottom: boolean;
  onSize: (
    clientId: string,
    size: { widthMm: number } | { heightMm: number },
  ) => SizeResult;
  onBottom: (clientId: string, bottomMm: number) => SizeResult;
  onRefuse: (message: string) => void;
};

export function SizeFields({
  clientId,
  wall,
  offsetMm,
  sizes,
  hasBottom,
  onSize,
  onBottom,
  onRefuse,
}: SizeFieldsProps) {
  const t = useTranslations('OpeningsEditor');
  const tRefusal = useTranslations('RoomElements.refusal');
  const cm = useCentimetres();
  const { widthMm, heightMm, bottomMm, width, height, maxBottomMm } = sizes;
  const resetKey = `${clientId}:${wall}:${offsetMm}:${widthMm}:${heightMm}:${bottomMm}`;

  const explain = useCallback(
    (dimension: Dimension, refusal: SizeRefusal) => {
      switch (refusal.reason) {
        case 'NO_SIZE':
          return tRefusal('NO_SIZE');
        case 'OUT_OF_RANGE':
          return t('outOfRange', {
            min: cm(refusal.minMm),
            max: cm(refusal.maxMm),
          });
        case 'NO_SPACE':
          if (refusal.widestMm !== null) {
            return t('widest', { width: cm(refusal.widestMm) });
          }
          return t(wall === null ? 'noWidthAnywhere' : 'noWidth');
        case 'BLOCKED':
          return t('blocked');
        case 'TOO_LOW':
          if (dimension === 'bottom') {
            return refusal.limitMm === null
              ? t('noBottom')
              : t('bottomTooHigh', { bottom: cm(refusal.limitMm) });
          }
          return refusal.limitMm === null
            ? t('noHeight')
            : t('tooHigh', { height: cm(refusal.limitMm) });
      }
    },
    [t, tRefusal, cm, wall],
  );
  const outcome = useCallback(
    (dimension: Dimension, result: SizeResult) =>
      result.ok ? undefined : explain(dimension, result),
    [explain],
  );
  const applyWidth = useCallback(
    (mm: number) => outcome('width', onSize(clientId, { widthMm: mm })),
    [clientId, onSize, outcome],
  );
  const applyHeight = useCallback(
    (mm: number) => outcome('height', onSize(clientId, { heightMm: mm })),
    [clientId, onSize, outcome],
  );
  const applyBottom = useCallback(
    (mm: number) => outcome('bottom', onBottom(clientId, mm)),
    [clientId, onBottom, outcome],
  );

  return (
    <div className={styles.fields}>
      <CentimetreField
        label={t('width')}
        hint={t('range', { min: cm(width.min), max: cm(width.max) })}
        invalidMessage={t('sizeNotANumber')}
        valueMm={widthMm}
        resetKey={resetKey}
        onApply={applyWidth}
        onRefuse={onRefuse}
      />
      <CentimetreField
        label={t('height')}
        hint={t('range', { min: cm(height.min), max: cm(height.max) })}
        invalidMessage={t('sizeNotANumber')}
        valueMm={heightMm}
        resetKey={resetKey}
        onApply={applyHeight}
        onRefuse={onRefuse}
      />
      {hasBottom ? (
        <CentimetreField
          label={t('bottom')}
          hint={
            maxBottomMm === null
              ? undefined
              : t('range', { min: cm(0), max: cm(maxBottomMm) })
          }
          invalidMessage={t('sizeNotANumber')}
          valueMm={bottomMm}
          resetKey={resetKey}
          onApply={applyBottom}
          onRefuse={onRefuse}
        />
      ) : null}
    </div>
  );
}
