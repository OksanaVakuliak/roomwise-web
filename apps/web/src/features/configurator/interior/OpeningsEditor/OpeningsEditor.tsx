'use client';

import type { PlacedOpening } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { ErrorState, ZoneSkeleton } from '@/components/system';
import { Modal, OpeningsPlan } from '@/components/ui';
import { useLang } from '@/lib/api/catalog';
import type { DraftRoom } from '@/lib/draft/schema';
import { NEIGHBOURS } from '@/lib/elements/describe';
import styles from './OpeningsEditor.module.css';
import { PlacementFields } from './PlacementFields';
import { SizeFields } from './SizeFields';
import { SkippedOpenings } from './SkippedOpenings';
import { useOpeningsEditor } from './use-openings-editor';

export type OpeningsEditorProps = {
  room: DraftRoom;
  onClose: () => void;
};

export function OpeningsEditor({ room, onClose }: OpeningsEditorProps) {
  const t = useTranslations('OpeningsEditor');
  const tWalls = useTranslations('RoomPreview.walls');
  const tRefusal = useTranslations('RoomElements.refusal');
  const locale = useLang();
  const {
    catalog,
    isError,
    refetch,
    layout,
    elements,
    selectedId,
    select,
    move,
    moveEnd,
    moveCancel,
    placeOnWall,
    placeAt,
    sizes,
    resize,
    lift,
  } = useOpeningsEditor(room);

  const nameOf = useCallback(
    (typeId: string) =>
      catalog?.types.find((type) => type.id === typeId)?.name[locale] ?? '',
    [catalog, locale],
  );
  const centimetres = useMemo(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
    [locale],
  );
  const wallLabels = useMemo(
    () => ({
      A: tWalls('A'),
      B: tWalls('B'),
      C: tWalls('C'),
      D: tWalls('D'),
    }),
    [tWalls],
  );
  const openingLabel = useCallback(
    ({ typeId, wall, offsetMm }: PlacedOpening) =>
      t('opening', {
        name: nameOf(typeId),
        wall: wallLabels[wall],
        distance: centimetres.format(offsetMm / 10),
        next: wallLabels[NEIGHBOURS[wall].start],
      }),
    [t, nameOf, wallLabels, centimetres],
  );
  const distanceLabel = useCallback(
    (mm: number) => t('value', { value: centimetres.format(mm / 10) }),
    [t, centimetres],
  );
  const pick = useCallback(
    (clientId: string) => {
      const { activeElement } = document;
      if (activeElement instanceof HTMLInputElement) activeElement.blur();
      select(clientId);
    },
    [select],
  );
  const retry = useCallback(() => refetch(), [refetch]);

  const { lengthM, widthM } = room;
  const placed = layout?.openings.find(
    ({ clientId }) => clientId === selectedId,
  );
  const skipped = layout?.skipped.find(
    ({ clientId }) => clientId === selectedId,
  );
  const selected = placed ?? skipped;
  const element = elements.find(({ clientId }) => clientId === selectedId);

  function content() {
    if (!catalog) {
      return isError ? (
        <ErrorState headingLevel={3} onRetry={retry} />
      ) : (
        <ZoneSkeleton kind="specification" />
      );
    }
    if (!layout || !lengthM || !widthM) {
      return <p className={styles.note}>{tRefusal('NO_SIZE')}</p>;
    }
    const wall = placed?.wall ?? element?.placement?.wall ?? null;
    const offsetMm = placed?.offsetMm ?? element?.placement?.offsetMm ?? 0;
    const hasBottom =
      (placed !== undefined || element?.placement !== undefined) &&
      catalog.types.find((type) => type.id === selected?.typeId)?.kind ===
        'WINDOW';
    return (
      <div className={styles.root}>
        <OpeningsPlan
          className={styles.plan}
          label={t('plan')}
          lengthCm={lengthM * 100}
          widthCm={widthM * 100}
          layout={layout}
          selectedId={selectedId}
          wallLabels={wallLabels}
          openingLabel={openingLabel}
          distanceLabel={distanceLabel}
          onSelect={pick}
          onMove={move}
          onMoveEnd={moveEnd}
          onMoveCancel={moveCancel}
        />
        <div className={styles.side}>
          {selected ? (
            <PlacementFields
              key={selected.clientId}
              clientId={selected.clientId}
              name={nameOf(selected.typeId)}
              wall={wall}
              offsetMm={offsetMm}
              restMm={
                placed
                  ? layout.walls[placed.wall].lengthMm -
                    placed.offsetMm -
                    placed.widthMm
                  : null
              }
              lowCeiling={skipped?.reason === 'TOO_LOW'}
              onWall={placeOnWall}
              onDistance={placeAt}
            />
          ) : (
            <p className={styles.note}>{t('hint')}</p>
          )}
          {selected && sizes ? (
            <SizeFields
              key={`size:${selected.clientId}`}
              clientId={selected.clientId}
              wall={wall}
              offsetMm={offsetMm}
              sizes={sizes}
              hasBottom={hasBottom}
              onSize={resize}
              onBottom={lift}
            />
          ) : null}
          <SkippedOpenings
            skipped={layout.skipped}
            selectedId={selectedId}
            nameOf={nameOf}
            onSelect={pick}
          />
        </div>
      </div>
    );
  }

  return (
    <Modal
      open
      placement="full"
      title={t('title')}
      closeLabel={t('close')}
      onClose={onClose}
    >
      {content()}
    </Modal>
  );
}
