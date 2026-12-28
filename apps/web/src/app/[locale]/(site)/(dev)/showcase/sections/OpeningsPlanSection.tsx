'use client';

import type { PlacedOpening, RoomLayout } from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useState } from 'react';
import { OpeningsPlan, type OpeningTarget } from '@/components/ui';
import { dimension } from '@/lib/format';

const BEDROOM = { lengthCm: 420, widthCm: 360 };

const COMMON = {
  typeId: '00000000-0000-4000-8000-000000000000',
  depthMm: 70,
  reduced: false,
  casing: null,
  sill: null,
};

const LAYOUT: RoomLayout = {
  wallThicknessMm: 120,
  walls: {
    A: { lengthMm: 3600 },
    B: { lengthMm: 4200 },
    C: { lengthMm: 3600 },
    D: { lengthMm: 4200 },
  },
  openings: [
    {
      ...COMMON,
      clientId: 'sample:door',
      kind: 'DOOR_INTERIOR',
      wall: 'A',
      offsetMm: 100,
      bottomMm: 0,
      widthMm: 800,
      heightMm: 2000,
    },
    {
      ...COMMON,
      clientId: 'sample:window',
      kind: 'WINDOW',
      wall: 'B',
      offsetMm: 1400,
      bottomMm: 850,
      widthMm: 1400,
      heightMm: 1500,
    },
  ],
  skirting: { floor: null, ceiling: null },
  skipped: [],
};

export function OpeningsPlanSection() {
  const t = useTranslations('ShowcaseOpeningsPlan');
  const locale = useLocale();
  const [layout, setLayout] = useState(LAYOUT);
  const [selectedId, setSelectedId] = useState<string | null>('sample:window');
  const beforeMove = useRef<RoomLayout | null>(null);

  const wallLabels = useMemo(
    () => ({ A: t('wallA'), B: t('wallB'), C: t('wallC'), D: t('wallD') }),
    [t],
  );
  const openingLabel = useCallback(
    ({ kind }: PlacedOpening) => t(kind === 'WINDOW' ? 'window' : 'door'),
    [t],
  );
  const distanceLabel = useCallback(
    (mm: number) => t('distance', { value: dimension(mm / 1000, locale) }),
    [t, locale],
  );
  const move = useCallback(
    (clientId: string, target: OpeningTarget) => {
      beforeMove.current ??= layout;
      setLayout((current) => ({
        ...current,
        openings: current.openings.map((opening) =>
          opening.clientId === clientId ? { ...opening, ...target } : opening,
        ),
      }));
    },
    [layout],
  );
  const nudge = useCallback((clientId: string, deltaMm: number) => {
    setLayout((current) => ({
      ...current,
      openings: current.openings.map((opening) => {
        if (opening.clientId !== clientId) return opening;
        const last = current.walls[opening.wall].lengthMm - opening.widthMm;
        const offsetMm = Math.min(
          Math.max(opening.offsetMm + deltaMm, 0),
          last,
        );
        return { ...opening, offsetMm };
      }),
    }));
  }, []);
  const keep = useCallback(() => {
    beforeMove.current = null;
  }, []);
  const restore = useCallback(() => {
    if (beforeMove.current) setLayout(beforeMove.current);
    beforeMove.current = null;
  }, []);

  return (
    <>
      <p>{t('hint')}</p>
      <OpeningsPlan
        {...BEDROOM}
        label={t('label')}
        layout={layout}
        selectedId={selectedId}
        wallLabels={wallLabels}
        openingLabel={openingLabel}
        distanceLabel={distanceLabel}
        onSelect={setSelectedId}
        onMove={move}
        onMoveEnd={keep}
        onMoveCancel={restore}
        onNudge={nudge}
      />
    </>
  );
}
