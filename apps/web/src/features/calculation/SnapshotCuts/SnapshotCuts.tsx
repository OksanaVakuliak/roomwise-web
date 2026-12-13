'use client';

import type { Cuts } from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { ConstructionCutView } from '@/features/configurator/interior/ConstructionCut/ConstructionCutView';
import type { VersionView } from '@/lib/api/calculations';
import { type CutLayerData, cutsKopecks } from '@/lib/engine/cuts';
import { displayMoney } from '@/lib/format';
import { useIsDesktop } from '@/lib/media';
import type { SnapshotCurrency } from '../snapshot-currency';
import { snapshotEstimate, snapshotRooms } from '../snapshot-model';
import styles from './SnapshotCuts.module.css';

export type SnapshotCutsProps = {
  version: VersionView;
  currency: SnapshotCurrency['currency'];
};

export function SnapshotCuts({ version, currency }: SnapshotCutsProps) {
  const t = useTranslations('CalculationPage');
  const locale = useLocale();
  const desktop = useIsDesktop();
  const cuts: Cuts | undefined = version.cuts;
  const kopecks = useMemo(() => {
    const lines = new Map(
      snapshotEstimate(version).lines.map((line) => [line.id, line]),
    );
    return cuts
      ? cutsKopecks(cuts, lines, version.exchangeRate?.rate ?? null)
      : null;
  }, [version, cuts]);

  const formatLayer = useCallback(
    (layer: CutLayerData) =>
      displayMoney(
        layer.amountCents ?? 0,
        kopecks?.get(layer) ?? null,
        currency,
        locale,
      ),
    [kopecks, currency, locale],
  );

  if (!cuts || !kopecks) {
    return null;
  }

  const names = new Map(
    snapshotRooms(version).map((room) => [room.clientId, room.name]),
  );
  const rooms = cuts.rooms.filter((room) =>
    room.constructions.some(
      (construction) =>
        construction.surface === 'FLOOR' && construction.productId !== null,
    ),
  );

  return (
    <div className={styles.root}>
      {rooms.map((room) => (
        <ConstructionCutView
          key={room.roomClientId}
          headingId={`snapshot-cut-${room.roomClientId}`}
          roomClientId={room.roomClientId}
          room={room}
          size={desktop ? 'desktop' : 'mobile'}
          headingLevel={2}
          title={t('cutTitle', { room: names.get(room.roomClientId) ?? '' })}
          formatLayer={formatLayer}
        />
      ))}
    </div>
  );
}
