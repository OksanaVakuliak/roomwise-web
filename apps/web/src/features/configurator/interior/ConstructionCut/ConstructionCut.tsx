'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { ErrorState } from '@/components/system';
import { CutLayer, CutLayers, SectionHeader, Skeleton } from '@/components/ui';
import { useRoomCuts, useRoomPricing } from '../../shell/use-room-pricing';
import {
  type CutConstructionView,
  type CutLayerView,
  toCutConstructions,
} from '../cut-view';
import styles from './ConstructionCut.module.css';

export type ConstructionCutProps = {
  roomClientId: string;
  size: 'mobile' | 'desktop';
  headingLevel?: 2 | 3;
};

const SKELETON_ROWS = [0, 1, 2];

export function ConstructionCut({
  roomClientId,
  size,
  headingLevel = 2,
}: ConstructionCutProps) {
  const t = useTranslations('Cut');
  const locale = useLocale() as 'uk' | 'en';
  const headingId = useId();
  const state = useRoomCuts(roomClientId);
  const pricing = useRoomPricing();

  if (state.status === 'error') {
    return <ErrorState headingLevel={headingLevel} onRetry={state.retry} />;
  }

  const header = (amount?: string) => (
    <SectionHeader
      id={headingId}
      level={headingLevel}
      size={size}
      title={t('title')}
      note={t('note')}
      amount={amount}
    />
  );

  if (state.status === 'loading' || pricing === null) {
    return (
      <section className={styles.root} aria-busy="true">
        {header()}
        <div
          className={styles.skeleton}
          role="status"
          aria-label={t('loading')}
        >
          {SKELETON_ROWS.map((row) => (
            <Skeleton key={row} variant="block" height="2.5rem" />
          ))}
        </div>
      </section>
    );
  }

  if (state.status === 'empty') {
    return (
      <section className={styles.root} aria-labelledby={headingId}>
        {header()}
        <p className={styles.hint}>{t('empty')}</p>
      </section>
    );
  }

  const constructions = toCutConstructions(
    state.room.constructions,
    { locale, formatPrice: pricing.formatLayer },
    'FLOOR',
  );

  if (constructions.length === 0) {
    return (
      <section className={styles.root} aria-labelledby={headingId}>
        {header()}
        <p className={styles.hint}>{t('empty')}</p>
      </section>
    );
  }

  const single = constructions.length === 1;

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      {header(single ? totalText(constructions[0]) : undefined)}
      {constructions.map((construction) => (
        <div key={`${construction.categoryId}:${construction.productId}`}>
          {single ? null : (
            <SectionHeader
              level={(headingLevel + 1) as 3 | 4}
              size={size}
              title={shareText(construction)}
              amount={totalText(construction)}
            />
          )}
          <CutLayers
            label={
              single
                ? t('layersLabel')
                : t('shareLayersLabel', {
                    share: construction.areaShare ?? 100,
                  })
            }
          >
            {construction.layers.map((layer) => (
              <CutLayer
                key={layer.key}
                kind={layer.kind}
                kindLabel={t(`status.${layer.statusKey}`)}
                role={layer.role}
                position={layer.position}
                size={size}
                material={layer.material}
                thickness={layer.thickness}
                name={layer.name}
                note={noteText(layer)}
                price={priceText(layer)}
                revision={
                  layer.revision === null
                    ? undefined
                    : {
                        number: layer.revision,
                        label: t('revisionLabel', { number: layer.revision }),
                      }
                }
              />
            ))}
          </CutLayers>
          {construction.productId === null ? (
            <p className={styles.hint}>{t('empty')}</p>
          ) : null}
        </div>
      ))}
    </section>
  );

  function totalText(construction: CutConstructionView) {
    return t(construction.thicknessKnown ? 'total' : 'totalAtLeast', {
      mm: construction.totalThicknessMm,
    });
  }

  function shareText(construction: CutConstructionView) {
    return t('share', { share: construction.areaShare ?? 100 });
  }

  function noteText(layer: CutLayerView) {
    const thickness =
      layer.thicknessMm !== null
        ? t('thickness', { mm: layer.thicknessMm })
        : t('thicknessUnknown');
    return `${thickness} · ${t(`statusNote.${layer.statusKey}`)}`;
  }

  function priceText(layer: CutLayerView) {
    if (layer.price !== null) {
      return layer.price;
    }
    return layer.statusKey === 'existing' ? '0' : t('priceIncluded');
  }
}
