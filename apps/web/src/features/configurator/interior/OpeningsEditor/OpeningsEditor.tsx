'use client';

import type { PlacedOpening } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { ErrorState, ZoneSkeleton } from '@/components/system';
import { Modal, OpeningsPlan, VisuallyHidden } from '@/components/ui';
import { useLang } from '@/lib/api/catalog';
import type { DraftRoom } from '@/lib/draft/schema';
import { NEIGHBOURS } from '@/lib/elements/describe';
import { placedMessage, useAnnouncer } from './announce';
import styles from './OpeningsEditor.module.css';
import { PlacementFields } from './PlacementFields';
import { SizeFields } from './SizeFields';
import { SkippedOpenings } from './SkippedOpenings';
import { type Outcome, useOpeningsEditor } from './use-openings-editor';

export type OpeningsEditorProps = {
  room: DraftRoom;
  onClose: () => void;
};

export function OpeningsEditor({ room, onClose }: OpeningsEditorProps) {
  const t = useTranslations('OpeningsEditor');
  const tWalls = useTranslations('RoomPreview.walls');
  const tRefusal = useTranslations('RoomElements.refusal');
  const tElements = useTranslations('RoomPreview.elements');
  const locale = useLang();
  const { notice, announce, clearVisible } = useAnnouncer();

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
  const settled = useRef<(outcome: Outcome) => void>(null);
  const onSettled = useCallback(
    (outcome: Outcome) => settled.current?.(outcome),
    [],
  );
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
    nudge,
  } = useOpeningsEditor(room, onSettled);

  const nameOf = useCallback(
    (typeId: string) =>
      catalog?.types.find((type) => type.id === typeId)?.name[locale] ?? '',
    [catalog, locale],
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
  const describeOutcome = useCallback(
    (outcome: Outcome) => {
      if ('reason' in outcome) {
        return tElements('skippedItem', {
          name: nameOf(outcome.typeId),
          reason: tElements(`reason.${outcome.reason}`),
        });
      }
      return placedMessage(t, outcome, {
        place: openingLabel(outcome),
        width: centimetres.format(outcome.widthMm / 10),
        height: centimetres.format(outcome.heightMm / 10),
        bottom: centimetres.format(outcome.bottomMm / 10),
      });
    },
    [t, tElements, nameOf, openingLabel, centimetres],
  );
  useLayoutEffect(() => {
    settled.current = (outcome) => announce(describeOutcome(outcome));
  });
  const onNudge = useCallback(
    (clientId: string, deltaMm: number) => {
      const result = nudge(clientId, deltaMm);
      const shown = layout?.openings.find(
        (opening) => opening.clientId === clientId,
      );
      if (!shown || !result || result.ok) return;
      const { neighbour } = result;
      const side = deltaMm < 0 ? 'start' : 'end';
      const reason = neighbour
        ? t('atOpening', { name: nameOf(neighbour.typeId) })
        : t('atCorner', { next: wallLabels[NEIGHBOURS[shown.wall][side]] });
      announce(reason, { visible: true });
    },
    [nudge, layout, t, nameOf, wallLabels, announce],
  );
  const pick = useCallback(
    (clientId: string) => {
      const { activeElement } = document;
      if (activeElement instanceof HTMLInputElement) activeElement.blur();
      clearVisible();
      select(clientId);
    },
    [clearVisible, select],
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
        <div className={styles.plan}>
          <OpeningsPlan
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
            onNudge={onNudge}
          />
          <p role="status" aria-atomic="true" className={styles.status}>
            {notice ? (
              notice.visible ? (
                <span key={notice.id} className={styles.announcement}>
                  {notice.text}
                </span>
              ) : (
                <VisuallyHidden key={notice.id}>{notice.text}</VisuallyHidden>
              )
            ) : null}
          </p>
        </div>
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
              onRefuse={announce}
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
              onRefuse={announce}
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
