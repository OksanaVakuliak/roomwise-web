'use client';

import type { PlacedOpening } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { NumberField, type OpeningTarget, Select } from '@/components/ui';
import { useLang } from '@/lib/api/catalog';
import { NEIGHBOURS } from '@/lib/elements/describe';
import { parseDecimal } from '@/lib/form/parseDecimal';
import styles from './OpeningsEditor.module.css';
import type { DistanceResult } from './use-openings-editor';

type Wall = PlacedOpening['wall'];

const WALLS: readonly Wall[] = ['A', 'B', 'C', 'D'];
const CM_MM = 10;

export type PlacementFieldsProps = {
  clientId: string;
  name: string;
  wall: Wall | null;
  offsetMm: number;
  restMm: number | null;
  lowCeiling: boolean;
  onWall: (clientId: string, wall: Wall, offsetMm: number) => boolean;
  onDistance: (clientId: string, target: OpeningTarget) => DistanceResult;
};

type Entry = {
  key: string;
  text: string;
  submitted: string;
  wallError: string | undefined;
  error: string | undefined;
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
}: PlacementFieldsProps) {
  const t = useTranslations('OpeningsEditor');
  const tWalls = useTranslations('RoomPreview.walls');
  const tRefusal = useTranslations('RoomElements.refusal');
  const locale = useLang();
  const centimetres = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: 1,
        useGrouping: false,
      }),
    [locale],
  );
  const cm = useCallback(
    (mm: number) => centimetres.format(mm / CM_MM),
    [centimetres],
  );
  const initial = cm(offsetMm);
  const key = `${clientId}:${wall}:${offsetMm}:${restMm === null}`;
  const fresh: Entry = {
    key,
    text: initial,
    submitted: initial,
    wallError: undefined,
    error: undefined,
  };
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
    },
    [clientId, offsetMm, lowCeiling, onWall, t, tWalls, tRefusal],
  );

  const changeText = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setEntry((current) => ({ ...current, text: value }));
  }, []);

  const settle = useCallback(
    (changes: Partial<Entry>) =>
      setEntry((current) => ({ ...current, error: undefined, ...changes })),
    [],
  );

  const { text, submitted } = entry;
  const apply = useCallback(() => {
    if (wall === null || text === submitted) return;
    const value = parseDecimal(text);
    if (value === null || value === undefined) {
      settle({ submitted: text, error: t('notANumber') });
      return;
    }
    const target = Math.round(value) * CM_MM;
    if (text === initial || target === offsetMm) {
      settle({ text: initial, submitted: initial });
      return;
    }
    const result = onDistance(clientId, { wall, offsetMm: target });
    if (result.ok) {
      settle({ submitted: text });
      return;
    }
    const { nearestMm } = result;
    settle({
      submitted: text,
      error:
        nearestMm === null
          ? t('noSpaceOnWall', { wall: tWalls(wall) })
          : t('noSpaceHere', { distance: cm(nearestMm) }),
    });
  }, [
    clientId,
    wall,
    offsetMm,
    initial,
    text,
    submitted,
    onDistance,
    settle,
    cm,
    t,
    tWalls,
  ]);

  const submit = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      apply();
    },
    [apply],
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
          <NumberField
            decimal
            label={t('distance', { next: tWalls(NEIGHBOURS[wall].start) })}
            unit={t('unit')}
            value={entry.text}
            error={entry.error}
            onChange={changeText}
            onBlur={apply}
            onKeyDown={submit}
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
