'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { ErrorState } from '@/components/system';
import {
  CutLayer,
  CutLayers,
  SectionHeader,
  Skeleton,
  ThicknessDimension,
} from '@/components/ui';
import { useRoomCuts } from '../../shell/use-room-pricing';
import { CutRemarks } from '../CutRemarks/CutRemarks';
import { remarkDomId } from '../CutRemarks/remark-id';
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

  if (state.status === 'error') {
    return <ErrorState headingLevel={headingLevel} onRetry={state.retry} />;
  }

  const header = () => (
    <SectionHeader
      id={headingId}
      level={headingLevel}
      size={size}
      title={t('title')}
      note={t('note')}
    />
  );

  if (state.status === 'loading') {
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

  const floor = toCutConstructions(
    state.room.constructions,
    { locale, formatPrice: state.formatLayer },
    'FLOOR',
  );
  const chosen = floor.filter(
    (construction) => construction.productId !== null,
  );
  const constructions = chosen.length > 0 ? chosen : floor.slice(0, 1);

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
      {header()}
      {constructions.map((construction) => {
        const idPrefix = `${headingId}-${construction.categoryId}`;
        const remarkByLayer = new Map(
          construction.remarks.map((remark) => [
            remark.layerKey,
            remark.number,
          ]),
        );
        return (
          <div key={`${construction.categoryId}:${construction.productId}`}>
            {single || construction.areaShare === null ? null : (
              <SectionHeader
                level={(headingLevel + 1) as 3 | 4}
                size={size}
                title={t('share', { share: construction.areaShare })}
              />
            )}
            <ThicknessDimension label={totalText(construction)} size={size}>
              <CutLayers
                label={
                  single || construction.areaShare === null
                    ? t('layersLabel')
                    : t('shareLayersLabel', {
                        share: construction.areaShare,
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
                    name={nameText(layer)}
                    note={noteText(layer)}
                    price={priceText(layer)}
                    remarkId={
                      remarkByLayer.has(layer.key)
                        ? remarkDomId(
                            idPrefix,
                            remarkByLayer.get(layer.key) ?? 0,
                          )
                        : undefined
                    }
                    revision={
                      layer.revision === null
                        ? undefined
                        : {
                            number: layer.revision,
                            label: t('revisionLabel', {
                              number: layer.revision,
                            }),
                          }
                    }
                  />
                ))}
              </CutLayers>
            </ThicknessDimension>
            <CutRemarks
              idPrefix={idPrefix}
              roomClientId={roomClientId}
              categoryId={construction.categoryId}
              remarks={construction.remarks}
              hints={construction.hints}
              size={size}
              formatDelta={state.formatDelta}
            />
            {construction.productId === null ? (
              <p className={styles.hint}>{t('empty')}</p>
            ) : null}
          </div>
        );
      })}
    </section>
  );

  function totalText(construction: CutConstructionView) {
    return t(construction.thicknessKnown ? 'total' : 'totalAtLeast', {
      mm: construction.totalThicknessMm,
    });
  }

  function nameText(layer: CutLayerView) {
    return layer.thicknessMm === null
      ? layer.name
      : t('layerName', { name: layer.name, mm: layer.thicknessMm });
  }

  function noteText(layer: CutLayerView) {
    const status = t(`statusNote.${layer.statusKey}`);
    return layer.thicknessMm === null
      ? `${t('thicknessUnknown')} · ${status}`
      : status;
  }

  function priceText(layer: CutLayerView) {
    if (layer.statusKey === 'existing') {
      return '0';
    }
    if (layer.statusKey === 'included') {
      return t('priceIncluded');
    }
    return layer.price ?? t('priceUnknown');
  }
}
