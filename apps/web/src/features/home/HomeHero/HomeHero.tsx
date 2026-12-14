'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useId, useMemo, useState } from 'react';
import { ButtonLink, EstimateStamp } from '@/components/ui';
import { CONFIGURATOR_PATH } from '@/config/routes';
import { area, dimension } from '@/lib/format';
import {
  DEMO_FLAT_HEIGHT,
  DEMO_FLAT_PLAN,
  DEMO_FLAT_WIDTH,
  type DemoRoomId,
  FLOOR_PRICE_CENTS,
  flatArea,
  flatCost,
  ROOM_IDS,
  roomArea,
  roomCost,
  roomSize,
} from '../demo-flat';
import {
  FLOOR_MATERIALS,
  type FloorMaterial,
} from '../FloorPattern/floor-materials';
import { HomePlan, type PlanRoomLabel } from '../HomePlan/HomePlan';
import { useCountUp } from '../use-count-up';
import { useDemoMoney } from '../use-demo-money';
import { FloorSwatches } from './FloorSwatches';
import styles from './HomeHero.module.css';

function isRoomId(id: string): id is DemoRoomId {
  return ROOM_IDS.some((roomId) => roomId === id);
}

export function HomeHero() {
  const t = useTranslations('Home');
  const tCost = useTranslations('CostPanel');
  const locale = useLocale();
  const titleId = useId();
  const money = useDemoMoney();
  const [material, setMaterial] = useState<FloorMaterial>('oak');
  const [selected, setSelected] = useState<DemoRoomId | null>(null);

  const select = useCallback((id: string) => {
    if (isRoomId(id)) {
      setSelected((current) => (current === id ? null : id));
    }
  }, []);

  const labels = useMemo(() => {
    const size = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return Object.fromEntries(
      ROOM_IDS.map((id) => {
        const name = t(`rooms.${id}`);
        const squareMeters = area(+roomArea(id).toFixed(1), locale);
        const { width, height } = roomSize(id);
        const label: PlanRoomLabel = {
          lines: [
            name,
            `${size.format(width)} × ${size.format(height)}`,
            squareMeters,
          ],
          ariaLabel: t('plan.room', { name, area: squareMeters }),
        };
        return [id, label];
      }),
    );
  }, [locale, t]);

  const cost = selected ? roomCost(selected, material) : flatCost(material);
  const parts = {
    base: money.amount(cost.base),
    materials: money.amount(cost.materials),
    engineering: money.amount(cost.engineering),
    additional: money.amount(cost.additional),
  };
  const total =
    parts.base + parts.materials + parts.engineering + parts.additional;
  const shown =
    Math.round(useCountUp(total, `${money.rateKey}:${locale}`) / 100) * 100;
  const label = selected ? t(`rooms.${selected}`) : t('panel.wholeFlat');
  const formattedTotal = money.format(total);

  const names = Object.fromEntries(
    FLOOR_MATERIALS.map((id) => [id, t(`floor.${id}`)]),
  ) as Record<FloorMaterial, string>;
  const prices = Object.fromEntries(
    FLOOR_MATERIALS.map((id) => [
      id,
      t('floor.perArea', { price: money.unit(FLOOR_PRICE_CENTS[id]) }),
    ]),
  ) as Record<FloorMaterial, string>;

  return (
    <section className={styles.root} aria-labelledby={titleId}>
      <div className={styles.grid}>
        <div className={styles.text}>
          <h1 id={titleId} className={styles.title}>
            {t('title')}
          </h1>
          <p className={styles.lead}>{t('lead')}</p>
          <ButtonLink
            href={CONFIGURATOR_PATH}
            kind="heat"
            className={styles.cta}
          >
            {t('start')}
          </ButtonLink>
        </div>
        <div className={styles.side}>
          <figure className={styles.plan}>
            <HomePlan
              layout={DEMO_FLAT_PLAN}
              material={material}
              labels={labels}
              widthLabel={dimension(DEMO_FLAT_WIDTH, locale)}
              heightLabel={dimension(DEMO_FLAT_HEIGHT, locale)}
              interactive
              selectedId={selected}
              onSelect={select}
              ariaLabel={t('plan.label', {
                area: area(+flatArea().toFixed(1), locale),
              })}
            />
          </figure>
          <p className={styles.hint}>
            {t(selected ? 'hint.room' : 'hint.flat')}
          </p>
          <section className={styles.panel} aria-label={t('panel.label')}>
            <EstimateStamp
              collapsible={false}
              totalLabel={label}
              total={formattedTotal}
              displayedTotal={money.format(shown)}
              announcement={t('panel.announcement', {
                label,
                total: formattedTotal,
              })}
              parts={[
                {
                  key: 'base',
                  label: tCost('base'),
                  value: money.format(parts.base),
                },
                {
                  key: 'materials',
                  label: tCost('materials'),
                  value: money.format(parts.materials),
                },
                {
                  key: 'engineering',
                  label: tCost('engineering'),
                  value: money.format(parts.engineering),
                },
                {
                  key: 'additional',
                  label: tCost('additional'),
                  value: money.format(parts.additional),
                },
              ]}
              actions={
                <FloorSwatches
                  legend={t('floor.label')}
                  value={material}
                  names={names}
                  prices={prices}
                  onChange={setMaterial}
                />
              }
            />
          </section>
        </div>
      </div>
    </section>
  );
}
