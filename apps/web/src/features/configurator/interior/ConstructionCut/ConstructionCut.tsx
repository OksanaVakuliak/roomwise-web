'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { ErrorState } from '@/components/system';
import { CutSwitch, type CutSwitchValue, Skeleton } from '@/components/ui';
import type { FinishSurface } from '@/lib/draft/surfaces';
import { useRoomCuts } from '../../shell/use-room-pricing';
import { CUT_TEXT_KEYS } from '../cut-surface';
import styles from './ConstructionCut.module.css';
import { ConstructionCutView, CutHeader } from './ConstructionCutView';

export type ConstructionCutProps = {
  roomClientId: string;
  size: 'mobile' | 'desktop';
  surface: FinishSurface | 'NONE';
  headingLevel?: 2 | 3;
};

const SKELETON_ROWS = [0, 1, 2];

export function ConstructionCut({
  roomClientId,
  size,
  surface: categorySurface,
  headingLevel = 2,
}: ConstructionCutProps) {
  const t = useTranslations('Cut');
  const headingId = useId();
  const state = useRoomCuts(roomClientId);
  const [chosen, setChosen] = useState<CutSwitchValue>('FLOOR');
  const surface = categorySurface === 'NONE' ? chosen : categorySurface;
  const switcher =
    categorySurface === 'NONE' ? (
      <CutSwitch
        label={t('switchLabel')}
        value={chosen}
        labels={{
          FLOOR: t('switchFloor'),
          WALLS: t('switchWalls'),
          CEILING: t('switchCeiling'),
        }}
        onValueChange={setChosen}
      />
    ) : null;

  if (state.status === 'error') {
    return <ErrorState headingLevel={headingLevel} onRetry={state.retry} />;
  }

  const header = (
    <CutHeader
      id={headingId}
      level={headingLevel}
      size={size}
      surface={surface}
    />
  );

  if (state.status === 'loading') {
    return (
      <section className={styles.root} aria-busy="true">
        {header}
        {switcher}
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
        {switcher}
        <p className={styles.hint}>{t(CUT_TEXT_KEYS[surface].empty)}</p>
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
      surface={surface}
      switcher={switcher}
      formatLayer={state.formatLayer}
      formatDelta={state.formatDelta}
    />
  );
}
