'use client';

import type { Cuts } from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  CutLayer,
  CutLayers,
  type CutSwitchValue,
  SectionHeader,
  ThicknessDimension,
} from '@/components/ui';
import type { CutLayerData } from '@/lib/engine/cuts';
import type { CutReplacement } from '../../shell/use-room-pricing';
import { CutRemarks } from '../CutRemarks/CutRemarks';
import { remarkDomId } from '../CutRemarks/remark-id';
import { CUT_TEXT_KEYS } from '../cut-surface';
import {
  type CutConstructionView,
  type CutLayerView,
  toCutConstructions,
} from '../cut-view';
import styles from './ConstructionCut.module.css';

export type ConstructionCutViewProps = {
  headingId: string;
  roomClientId: string;
  room: Cuts['rooms'][number];
  size: 'mobile' | 'desktop';
  headingLevel: 2 | 3;
  surface?: CutSwitchValue;
  switcher?: ReactNode;
  title?: string;
  formatLayer: (layer: CutLayerData) => string;
  formatDelta?: (categoryId: string, replacement: CutReplacement) => string;
};

export function CutHeader({
  id,
  level,
  size,
  surface = 'FLOOR',
  title,
}: {
  id: string;
  level: 2 | 3;
  size: 'mobile' | 'desktop';
  surface?: CutSwitchValue;
  title?: string;
}) {
  const t = useTranslations('Cut');
  return (
    <SectionHeader
      id={id}
      level={level}
      size={size}
      title={title ?? t(CUT_TEXT_KEYS[surface].title)}
      note={t('note')}
    />
  );
}

export function ConstructionCutView({
  headingId,
  roomClientId,
  room,
  size,
  headingLevel,
  surface = 'FLOOR',
  switcher,
  title,
  formatLayer,
  formatDelta,
}: ConstructionCutViewProps) {
  const t = useTranslations('Cut');
  const locale = useLocale() as 'uk' | 'en';
  const keys = CUT_TEXT_KEYS[surface];
  const header = () => (
    <>
      <CutHeader
        id={headingId}
        level={headingLevel}
        size={size}
        surface={surface}
        title={title}
      />
      {switcher}
    </>
  );

  const all = toCutConstructions(
    room.constructions,
    { locale, formatPrice: formatLayer },
    surface,
  );
  const chosen = all.filter((construction) => construction.productId !== null);
  const constructions = chosen.length > 0 ? chosen : all.slice(0, 1);

  if (constructions.length === 0) {
    return (
      <section className={styles.root} aria-labelledby={headingId}>
        {header()}
        <p className={styles.hint}>{t(keys.empty)}</p>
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
                    ? t(keys.layers)
                    : t(keys.shareLayers, {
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
                    context={
                      layer.host === null
                        ? undefined
                        : t('insertIn', { host: layer.host })
                    }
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
              formatDelta={formatDelta}
              readOnly={formatDelta === undefined}
            />
            {construction.productId === null ? (
              <p className={styles.hint}>{t(keys.empty)}</p>
            ) : null}
          </div>
        );
      })}
    </section>
  );

  function totalText(construction: CutConstructionView) {
    return t(construction.thicknessKnown ? keys.total : keys.totalAtLeast, {
      mm: construction.totalThicknessMm,
    });
  }

  function nameText(layer: CutLayerView) {
    return layer.thicknessMm === null
      ? layer.name
      : t('layerName', { name: layer.name, mm: layer.thicknessMm });
  }

  function noteText(layer: CutLayerView) {
    const status =
      layer.host !== null && layer.statusKey === 'new'
        ? t('insertNote')
        : t(`statusNote.${layer.statusKey}`);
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
