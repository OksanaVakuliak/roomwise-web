'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { Link, SectionHeader, VisuallyHidden } from '@/components/ui';
import { calculationPath } from '@/config/routes';
import { area, dimension } from '@/lib/format';
import { useIsDesktop } from '@/lib/media';
import { DEMO_EXAMPLES, type DemoExample } from '../demo-examples';
import { HomePlan, type PlanRoomLabel } from '../HomePlan/HomePlan';
import { HomeWrap } from '../HomeWrap/HomeWrap';
import { useDemoMoney } from '../use-demo-money';
import { BathroomFixtures } from './BathroomFixtures';
import styles from './HomeExamples.module.css';

const SNAPSHOT_VERSION = 1;

export function HomeExamples() {
  const t = useTranslations('Home');
  const locale = useLocale();
  const headingId = useId();
  const money = useDemoMoney();
  const size = useIsDesktop() ? 'desktop' : 'mobile';

  function labelsOf(example: DemoExample) {
    return Object.fromEntries(
      example.labeledRooms.map((id) => {
        const label: PlanRoomLabel = { lines: [t(`rooms.${id}`)] };
        return [id, label];
      }),
    );
  }

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <HomeWrap className={styles.wrap}>
        <SectionHeader
          id={headingId}
          level={2}
          size={size}
          title={t('examples.title')}
          note={t('examples.note')}
        />
        <ul className={styles.cards}>
          {DEMO_EXAMPLES.map((example) => {
            const name = t(`examples.names.${example.id}`);
            const total =
              money.currency === 'UAH' ? example.uahKopecks : example.usdCents;
            const { layout } = example;
            return (
              <li key={example.id} className={styles.card}>
                <div className={styles.thumb}>
                  <HomePlan
                    layout={layout}
                    material="oak"
                    labels={labelsOf(example)}
                    widthLabel={dimension(layout.width, locale)}
                    heightLabel={dimension(layout.height, locale)}
                    fixtures={
                      example.id === 'bathroom' ? (
                        <BathroomFixtures view={layout.view} />
                      ) : undefined
                    }
                  />
                </div>
                <div className={styles.body}>
                  <h3 className={styles.name}>{name}</h3>
                  <p className={styles.meta}>
                    {t('examples.meta', {
                      area: area(example.areaM2, locale),
                      rooms: t('examples.rooms', { count: example.roomCount }),
                    })}
                  </p>
                  <p className={styles.sum}>{money.format(total)}</p>
                  <Link
                    className={styles.open}
                    href={calculationPath(example.publicId, SNAPSHOT_VERSION)}
                  >
                    {t('examples.open')}
                    <VisuallyHidden>: {name}</VisuallyHidden>
                    <span aria-hidden="true"> →</span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </HomeWrap>
    </section>
  );
}
