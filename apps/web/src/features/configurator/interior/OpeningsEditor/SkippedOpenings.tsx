'use client';

import type { RoomLayout } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback, useId } from 'react';
import { Button } from '@/components/ui';
import styles from './OpeningsEditor.module.css';

type Skipped = RoomLayout['skipped'][number];

export type SkippedOpeningsProps = {
  skipped: Skipped[];
  selectedId: string | null;
  nameOf: (typeId: string) => string;
  onSelect: (clientId: string) => void;
};

type ItemProps = {
  clientId: string;
  label: string;
  pressed: boolean;
  onSelect: (clientId: string) => void;
};

function SkippedItem({ clientId, label, pressed, onSelect }: ItemProps) {
  const select = useCallback(() => onSelect(clientId), [clientId, onSelect]);

  return (
    <li>
      <Button
        kind="outline"
        className={styles.item}
        aria-pressed={pressed}
        onClick={select}
      >
        {label}
      </Button>
    </li>
  );
}

export function SkippedOpenings({
  skipped,
  selectedId,
  nameOf,
  onSelect,
}: SkippedOpeningsProps) {
  const t = useTranslations('OpeningsEditor');
  const tElements = useTranslations('RoomPreview.elements');
  const headingId = useId();

  if (skipped.length === 0) return null;

  return (
    <section className={styles.skipped} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        {t('skipped')}
      </h3>
      <ul className={styles.items}>
        {skipped.map(({ clientId, typeId, reason }) => (
          <SkippedItem
            key={clientId}
            clientId={clientId}
            label={tElements('skippedItem', {
              name: nameOf(typeId),
              reason: tElements(`reason.${reason}`),
            })}
            pressed={clientId === selectedId}
            onSelect={onSelect}
          />
        ))}
      </ul>
    </section>
  );
}
