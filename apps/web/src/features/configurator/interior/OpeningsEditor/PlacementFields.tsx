'use client';

import type { PlacedOpening } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useState } from 'react';
import { type OpeningTarget, Select } from '@/components/ui';
import { NEIGHBOURS } from '@/lib/elements/describe';
import { CentimetreField } from './CentimetreField';
import styles from './OpeningsEditor.module.css';
import { useCentimetres } from './use-centimetres';
import type { DistanceResult } from './use-openings-editor';

type Wall = PlacedOpening['wall'];

const WALLS: readonly Wall[] = ['A', 'B', 'C', 'D'];

export type PlacementFieldsProps = {
  clientId: string;
  name: string;
  wall: Wall | null;
  offsetMm: number;
  restMm: number | null;
  lowCeiling: boolean;
  onWall: (clientId: string, wall: Wall, offsetMm: number) => boolean;
  onDistance: (clientId: string, target: OpeningTarget) => DistanceResult;
  onRefuse: (message: string) => void;
};

export function PlacementFields({
  clientId,
  name,
  wall,
  offsetMm,
  restMm,
  lowCeiling,
  onWall,
  onDistance,
  onRefuse,
}: PlacementFieldsProps) {
  const t = useTranslations('OpeningsEditor');
  const tWalls = useTranslations('RoomPreview.walls');
  const tRefusal = useTranslations('RoomElements.refusal');
  const cm = useCentimetres();
  const key = `${clientId}:${wall}:${offsetMm}:${restMm}:${lowCeiling}`;
  const fresh = { key, wallError: undefined as string | undefined };
  const [stored, setEntry] = useState(fresh);
  const entry = stored.key === key ? stored : fresh;
  if (stored.key !== key) setEntry(fresh);

  const changeWall = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      const next = event.target.value as Wall;
      if (onWall(clientId, next, offsetMm)) return;
      const message = lowCeiling
        ? tRefusal('TOO_LOW')
        : t('noSpaceOnWall', { wall: tWalls(next) });
      setEntry((current) => ({ ...current, wallError: message }));
      onRefuse(message);
    },
    [clientId, offsetMm, lowCeiling, onWall, onRefuse, t, tWalls, tRefusal],
  );

  const applyDistance = useCallback(
    (mm: number) => {
      if (wall === null) return undefined;
      const result = onDistance(clientId, { wall, offsetMm: mm });
      if (result.ok) return undefined;
      const { nearestMm } = result;
      return nearestMm === null
        ? t('noSpaceOnWall', { wall: tWalls(wall) })
        : t('noSpaceHere', { distance: cm(nearestMm) });
    },
    [clientId, wall, onDistance, cm, t, tWalls],
  );

  return (
    <div className={styles.fields}>
      <h3 className={styles.heading}>{name}</h3>
      <Select
        label={t('wall')}
        placeholder={t('choosePlace')}
        value={wall ?? ''}
        error={entry.wallError}
        onChange={changeWall}
      >
        {WALLS.map((option) => (
          <option key={option} value={option}>
            {tWalls(option)}
          </option>
        ))}
      </Select>
      {wall !== null && restMm !== null ? (
        <>
          <CentimetreField
            label={t('distance', { next: tWalls(NEIGHBOURS[wall].start) })}
            invalidMessage={t('notANumber')}
            valueMm={offsetMm}
            resetKey={key}
            onApply={applyDistance}
            onRefuse={onRefuse}
          />
          <p className={styles.note}>
            {t('other', {
              next: tWalls(NEIGHBOURS[wall].end),
              distance: cm(restMm),
            })}
          </p>
        </>
      ) : null}
    </div>
  );
}
