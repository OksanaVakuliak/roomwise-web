'use client';

import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { SectionHeader } from '@/components/ui';
import { RoomPlans } from '@/features/configurator/interior/RoomPlans/RoomPlans';
import { usePlanItem } from '@/features/configurator/interior/RoomPlans/use-plan-item';
import { RoomPreviewView } from '@/features/configurator/interior/RoomPreview/RoomPreviewView';
import { useRoomSurfaces } from '@/features/configurator/interior/use-room-surfaces';
import type { VersionView } from '@/lib/api/calculations';
import { useIsDesktop } from '@/lib/media';
import {
  type SnapshotRoomView,
  snapshotProductNames,
  snapshotRoomViews,
} from '../snapshot-model';
import styles from './SnapshotRooms.module.css';

export type SnapshotRoomsProps = {
  version: VersionView;
};

type SnapshotRoomProps = {
  view: SnapshotRoomView;
  productNames: ReadonlyMap<string, string>;
  elementTypes: NonNullable<VersionView['elements']>['types'];
};

function SnapshotRoom({ view, productNames, elementTypes }: SnapshotRoomProps) {
  const surfaces = useRoomSurfaces(view.room, productNames);

  return (
    <RoomPreviewView
      room={view.room}
      name={view.name}
      surfaces={surfaces}
      layout={view.layout}
      elementTypes={elementTypes}
    />
  );
}

export function SnapshotRooms({ version }: SnapshotRoomsProps) {
  const t = useTranslations('CalculationPage');
  const titleId = useId();
  const desktop = useIsDesktop();
  const planItem = usePlanItem(desktop);
  const [selected, setSelected] = useState<string | null>(null);
  const views = useMemo(() => snapshotRoomViews(version), [version]);
  const productNames = useMemo(
    () => snapshotProductNames(version.lines),
    [version],
  );
  const current =
    views.find((view) => view.room.clientId === selected) ?? views[0];

  if (!current || !version.elements) {
    return null;
  }

  const items = views.map(({ room, name, layout }) => ({
    ...planItem(room, name),
    layout,
  }));
  const size = desktop ? 'desktop' : 'mobile';

  return (
    <section className={styles.root} aria-labelledby={titleId}>
      <SectionHeader id={titleId} size={size} title={t('roomsTitle')} />
      <RoomPlans
        label={t('roomsTitle')}
        items={items}
        value={current.room.clientId}
        size={size}
        onValueChange={setSelected}
      />
      <SnapshotRoom
        view={current}
        productNames={productNames}
        elementTypes={version.elements.types}
      />
    </section>
  );
}
