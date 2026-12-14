import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { ButtonLink } from '@/components/ui';
import { CONFIGURATOR_PATH } from '@/config/routes';
import { HomeWrap } from '../HomeWrap/HomeWrap';
import styles from './HomeFinal.module.css';

export function HomeFinal() {
  const t = useTranslations('Home');
  const headingId = useId();

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <div className={styles.band}>
        <HomeWrap className={styles.wrap}>
          <h2 id={headingId} className={styles.title}>
            {t('final.title')}
          </h2>
          <ButtonLink
            href={CONFIGURATOR_PATH}
            kind="heat"
            className={styles.cta}
          >
            {t('start')}
          </ButtonLink>
          <p className={styles.note}>{t('final.note')}</p>
        </HomeWrap>
      </div>
    </section>
  );
}
