'use client';

import { useTranslations } from 'next-intl';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import type { IconName } from '@/components/ui';
import {
  CutLayer,
  CutLayers,
  Icon,
  Remark,
  SectionHeader,
  ThicknessDimension,
} from '@/components/ui';
import { cx } from '@/lib/cx';
import { useIsDesktop, usePrefersReducedMotion } from '@/lib/media';
import { DEMO_CUT_LAYERS, DEMO_CUT_TOTAL_MM } from '../demo-cut';
import { HomeWrap } from '../HomeWrap/HomeWrap';
import { useDemoMoney } from '../use-demo-money';
import styles from './HomeCut.module.css';

const BENEFITS = [
  { id: 'preview', icon: 'box' },
  { id: 'estimate', icon: 'listDetails' },
  { id: 'link', icon: 'link' },
] as const satisfies readonly { id: string; icon: IconName }[];

function useSettle(): [RefObject<HTMLDivElement | null>, boolean] {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      reduced ||
      typeof IntersectionObserver === 'undefined' ||
      node.getBoundingClientRect().top < window.innerHeight
    ) {
      return;
    }
    setArmed(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setArmed(false);
          observer.disconnect();
        }
      },
      { threshold: 0 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      setArmed(false);
    };
  }, [reduced]);

  return [ref, armed && !reduced];
}

export function HomeCut() {
  const t = useTranslations('Home');
  const tCut = useTranslations('Cut');
  const headingId = useId();
  const remarkId = useId();
  const money = useDemoMoney();
  const size = useIsDesktop() ? 'desktop' : 'mobile';
  const [stage, armed] = useSettle();

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <HomeWrap className={styles.wrap}>
        <SectionHeader
          id={headingId}
          level={2}
          size={size}
          title={t('cut.title')}
        />
        <div className={styles.grid}>
          <div ref={stage} className={cx(styles.figure, armed && styles.armed)}>
            <div className={styles.drawing}>
              <ThicknessDimension
                label={tCut('total', { mm: DEMO_CUT_TOTAL_MM })}
                size={size}
              >
                <CutLayers label={tCut('layersLabel')}>
                  {DEMO_CUT_LAYERS.map((layer, index) => {
                    const name = t(`cut.layers.${layer.id}`);
                    return (
                      <CutLayer
                        key={layer.id}
                        kind={layer.kind}
                        kindLabel={tCut(`status.${layer.kind}`)}
                        role={layer.role}
                        position={index === 0 ? 'first' : 'rest'}
                        size={size}
                        material={layer.material}
                        thickness={layer.height}
                        name={tCut('layerName', {
                          name,
                          mm: layer.thicknessMm,
                        })}
                        note={tCut(`statusNote.${layer.kind}`)}
                        price={priceOf(layer.kind, layer.priceCents)}
                        remarkId={
                          layer.kind === 'problem' ? remarkId : undefined
                        }
                        revision={
                          layer.kind === 'problem'
                            ? {
                                number: 1,
                                label: tCut('revisionLabel', { number: 1 }),
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </CutLayers>
              </ThicknessDimension>
            </div>
            <Remark
              id={remarkId}
              number={1}
              size={size}
              title={t('cut.remark.title')}
              text={t('cut.remark.text')}
              suggestion={t('cut.remark.suggestion')}
            />
          </div>
          <ul className={styles.benefits} aria-label={t('cut.benefits.label')}>
            {BENEFITS.map((benefit) => (
              <li key={benefit.id} className={styles.benefit}>
                <span className={styles.icon}>
                  <Icon name={benefit.icon} size="lg" />
                </span>
                <div>
                  <b className={styles.title}>
                    {t(`cut.benefits.${benefit.id}.title`)}
                  </b>
                  <span className={styles.text}>
                    {t(`cut.benefits.${benefit.id}.text`)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </HomeWrap>
    </section>
  );

  function priceOf(kind: string, cents: number | null) {
    if (kind === 'existing') {
      return '0';
    }
    if (cents === null) {
      return tCut('priceIncluded');
    }
    return t('floor.perArea', { price: money.unit(cents) });
  }
}
