'use client';

import {
  type ElementKind,
  MAX_ROOM_ELEMENTS,
  type OpeningKind,
} from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ErrorState, ZoneSkeleton } from '@/components/system';
import { Button, IconButton, Select, SwitchRow } from '@/components/ui';
import { useLang } from '@/lib/api/catalog';
import type { DraftRoom } from '@/lib/draft/schema';
import type { FinishKind } from '@/lib/elements/edit';
import { OpeningCounter } from '../../shell/OpeningCounter/OpeningCounter';
import { useRoomElements } from '../../shell/use-room-elements';
import { OpeningsEditor } from '../OpeningsEditor/OpeningsEditor';
import styles from './RoomElements.module.css';

const PERMANENT: readonly OpeningKind[] = ['DOOR_INTERIOR', 'WINDOW'];

type FinishSwitchProps = {
  kind: FinishKind;
  name: string;
  on: boolean;
  onToggle: (kind: FinishKind, on: boolean) => void;
};

function FinishSwitch({ kind, name, on, onToggle }: FinishSwitchProps) {
  const toggle = useCallback(
    (next: boolean) => onToggle(kind, next),
    [kind, onToggle],
  );

  return <SwitchRow title={name} checked={on} onCheckedChange={toggle} />;
}

export function RoomElements({ room }: { room: DraftRoom }) {
  const t = useTranslations('RoomElements');
  const locale = useLang();
  const {
    catalog,
    isError,
    refetch,
    openings,
    finishes,
    setCount,
    add,
    toggleFinish,
    reset,
    refusal,
  } = useRoomElements(room);
  const [picked, setPicked] = useState<OpeningKind | null>(null);
  const [arranging, setArranging] = useState(false);
  const noSizeId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const openingsRef = useRef<HTMLDivElement>(null);
  const removed = useRef(false);
  const added = useRef<OpeningKind | null>(null);

  useLayoutEffect(() => {
    if (removed.current) {
      removed.current = false;
      selectRef.current?.focus();
    }
    if (added.current) {
      if (!selectRef.current) {
        openingsRef.current
          ?.querySelector<HTMLButtonElement>(
            `[data-kind="${added.current}"] button:last-of-type`,
          )
          ?.focus();
      }
      added.current = null;
    }
  });

  const changeCount = useCallback(
    (kind: OpeningKind, count: number) => {
      removed.current = count === 0 && !PERMANENT.includes(kind);
      setCount(kind, count);
    },
    [setCount],
  );
  const pick = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setPicked(event.target.value as OpeningKind),
    [],
  );
  const addPicked = useCallback(() => {
    if (picked === null) return;
    added.current = picked;
    add(picked);
  }, [add, picked]);
  const retry = useCallback(() => refetch(), [refetch]);
  const locked = room.elements === null;
  const handleReset = useCallback(() => {
    if (!locked) reset();
  }, [locked, reset]);

  const sized = Boolean(room.lengthM && room.widthM && room.heightM);
  const arrange = useCallback(() => {
    if (sized) setArranging(true);
  }, [sized]);
  const closeEditor = useCallback(() => setArranging(false), []);

  if (!catalog) {
    return isError ? (
      <ErrorState headingLevel={3} onRetry={retry} />
    ) : (
      <ZoneSkeleton kind="specification" />
    );
  }

  const nameOf = (kind: ElementKind) =>
    catalog.types.find((type) => type.kind === kind)?.name[locale] ?? '';
  const shown = openings.filter(
    ({ kind, count }) => count > 0 || PERMANENT.includes(kind),
  );
  const offered = openings.filter(
    (opening) => !shown.some(({ kind }) => kind === opening.kind),
  );
  if (picked !== null && !offered.some(({ kind }) => kind === picked)) {
    setPicked(null);
  }
  const message = refusal
    ? t(`refusal.${refusal.reason}`, { max: MAX_ROOM_ELEMENTS })
    : null;
  const addRefused = picked !== null && refusal?.kind === picked;
  const finishRefused = finishes.some(({ kind }) => kind === refusal?.kind);

  return (
    <div className={styles.root}>
      <fieldset className={styles.group}>
        <legend className={styles.heading}>{t('openings')}</legend>
        <div ref={openingsRef} className={styles.list}>
          {shown.map(({ kind, count }) => (
            <div key={kind} data-kind={kind}>
              <OpeningCounter
                kind={kind}
                name={nameOf(kind)}
                count={count}
                refusal={refusal?.kind === kind ? refusal.reason : undefined}
                onCountChange={changeCount}
              />
            </div>
          ))}
        </div>
        <div className={styles.arrange}>
          <Button
            kind="outline"
            aria-disabled={!sized || undefined}
            aria-describedby={sized ? undefined : noSizeId}
            onClick={arrange}
          >
            {t('arrange')}
          </Button>
          {sized ? null : (
            <p id={noSizeId} className={styles.note}>
              {t('refusal.NO_SIZE')}
            </p>
          )}
        </div>
      </fieldset>
      {offered.length > 0 ? (
        <div className={styles.adder}>
          <Select
            ref={selectRef}
            label={t('add')}
            placeholder={t('addPlaceholder')}
            value={picked ?? ''}
            onChange={pick}
            className={styles.choice}
          >
            {offered.map(({ kind }) => (
              <option key={kind} value={kind}>
                {nameOf(kind)}
              </option>
            ))}
          </Select>
          <IconButton
            icon="plus"
            label={t('addConfirm')}
            aria-disabled={picked === null || undefined}
            onClick={addPicked}
          />
        </div>
      ) : null}
      <p className={styles.refusal} role="status">
        {addRefused ? message : null}
      </p>
      <fieldset className={styles.group}>
        <legend className={styles.heading}>{t('finishes')}</legend>
        <div className={styles.list}>
          {finishes.map(({ kind, on }) => (
            <FinishSwitch
              key={kind}
              kind={kind}
              name={nameOf(kind)}
              on={on}
              onToggle={toggleFinish}
            />
          ))}
        </div>
        <p className={styles.refusal} role="status">
          {finishRefused ? message : null}
        </p>
      </fieldset>
      <Button
        kind="outline"
        className={styles.reset}
        aria-disabled={locked || undefined}
        onClick={handleReset}
      >
        {t('reset')}
      </Button>
      {arranging ? <OpeningsEditor room={room} onClose={closeEditor} /> : null}
    </div>
  );
}
