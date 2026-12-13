'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { ErrorState } from '@/components/system';
import { Skeleton } from '@/components/ui';
import { useRoomCuts } from '../../shell/use-room-pricing';
import styles from './ConstructionCut.module.css';
import { ConstructionCutView, CutHeader } from './ConstructionCutView';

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
  const headingId = useId();
  const state = useRoomCuts(roomClientId);

  if (state.status === 'error') {
    return <ErrorState headingLevel={headingLevel} onRetry={state.retry} />;
  }

  const header = <CutHeader id={headingId} level={headingLevel} size={size} />;

  if (state.status === 'loading') {
    return (
      <section className={styles.root} aria-busy="true">
        {header}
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
        {header}
        <p className={styles.hint}>{t('empty')}</p>
      </section>
    );
  }

  return (
    <ConstructionCutView
      headingId={headingId}
      roomClientId={roomClientId}
      room={state.room}
      size={size}
      headingLevel={headingLevel}
      formatLayer={state.formatLayer}
      formatDelta={state.formatDelta}
    />
  );
}
