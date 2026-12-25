'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import {
  RoomCanvas,
  RoomScene,
  type SceneOpening,
  type SceneSkirting,
  VisuallyHidden,
} from '@/components/ui';
import { area, dimension } from '@/lib/format';
import { usePrefersReducedMotion } from '@/lib/media';
import type { RoomSceneInput, SceneStatus } from '@/lib/room-3d/types';
import { useSceneColors } from '@/lib/room-3d/use-scene-colors';
import styles from './RoomCanvasSection.module.css';

const ROOM = { lengthM: 4.2, widthM: 3.6, heightM: 2.7 };

const FALLBACK_OPENINGS: SceneOpening[] = [
  {
    id: 'door',
    wall: 'A',
    kind: 'DOOR_INTERIOR',
    offsetCm: 40,
    bottomCm: 0,
    widthCm: 80,
    heightCm: 200,
  },
  {
    id: 'window',
    wall: 'B',
    kind: 'WINDOW',
    offsetCm: 140,
    bottomCm: 85,
    widthCm: 140,
    heightCm: 150,
    sill: { depthCm: 25, thicknessCm: 3 },
  },
];

const FALLBACK_SKIRTING: SceneSkirting = {
  heightCm: 6,
  runs: [
    { wall: 'A', fromCm: 0, toCm: 40 },
    { wall: 'A', fromCm: 120, toCm: 360 },
    { wall: 'B', fromCm: 0, toCm: 420 },
  ],
};

const WALL_THICKNESS_CM = 12;

const SECTIONS = ['floor', 'wall', 'ceiling'] as const;

const NEUTRAL = { kind: 'neutral', reason: 'unselected' } as const;

const NEUTRAL_INPUT: RoomSceneInput = {
  roomKey: 'showcase-neutral',
  ...ROOM,
  surfaces: { floor: NEUTRAL, walls: NEUTRAL, ceiling: NEUTRAL },
};

const COLORED_INPUT: RoomSceneInput = {
  roomKey: 'showcase-colored',
  ...ROOM,
  surfaces: {
    floor: { kind: 'color', productId: 'floor', name: 'Oak', color: '#b08a5c' },
    walls: {
      kind: 'color',
      productId: 'walls',
      name: 'Paint',
      color: '#dcd3c4',
    },
    ceiling: NEUTRAL,
  },
};

type CanvasStageProps = {
  input: RoomSceneInput;
  name: string;
  caption: string;
};

function CanvasStage({ input, name, caption }: CanvasStageProps) {
  const t = useTranslations('ShowcaseRoomCanvas');
  const room = useTranslations('RoomPreview');
  const locale = useLocale();
  const descriptionId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const colors = useSceneColors(stage);
  const [status, setStatus] = useState<SceneStatus>('loading');

  return (
    <div className={styles.stack}>
      <p>{caption}</p>
      <div ref={setStage} className={styles.stage}>
        {colors ? (
          <RoomCanvas
            input={input}
            colors={colors}
            reducedMotion={reducedMotion}
            onStatus={setStatus}
            label={room('label', { name })}
            describedBy={descriptionId}
            roleDescription={room('roleDescription')}
            dimensionLabels={{
              length: dimension(ROOM.lengthM, locale),
              width: dimension(ROOM.widthM, locale),
              height: dimension(ROOM.heightM, locale),
            }}
          />
        ) : null}
      </div>
      <VisuallyHidden>
        <span id={descriptionId}>
          {room('description', {
            name,
            length: dimension(ROOM.lengthM, locale),
            width: dimension(ROOM.widthM, locale),
            height: dimension(ROOM.heightM, locale),
            area: area(ROOM.lengthM * ROOM.widthM, locale),
          })}
        </span>
      </VisuallyHidden>
      <p className={styles.status}>
        {t('status', { status: t(`statuses.${status}`) })}
      </p>
    </div>
  );
}

export function RoomCanvasSection() {
  const t = useTranslations('ShowcaseRoomCanvas');
  const room = useTranslations('RoomPreview');
  const locale = useLocale();

  const lengthLabel = dimension(ROOM.lengthM, locale);
  const widthLabel = dimension(ROOM.widthM, locale);
  const heightLabel = dimension(ROOM.heightM, locale);
  const bedroom = t('bedroom');

  return (
    <>
      <p>{t('intro')}</p>

      <h3>{t('neutralHeading')}</h3>
      <CanvasStage
        input={NEUTRAL_INPUT}
        name={t('neutralName')}
        caption={t('neutralCaption')}
      />

      <h3>{t('coloredHeading')}</h3>
      <CanvasStage
        input={COLORED_INPUT}
        name={t('coloredName')}
        caption={t('coloredCaption')}
      />

      <h3>{t('fallbackHeading')}</h3>
      <p>{t('fallbackCaption')}</p>
      <div className={styles.fallback}>
        <RoomScene
          lengthCm={Math.round(ROOM.lengthM * 100)}
          widthCm={Math.round(ROOM.widthM * 100)}
          heightCm={Math.round(ROOM.heightM * 100)}
          lengthLabel={lengthLabel}
          widthLabel={widthLabel}
          heightLabel={heightLabel}
          openings={FALLBACK_OPENINGS}
          skirting={FALLBACK_SKIRTING}
          wallThicknessCm={WALL_THICKNESS_CM}
          description={room('fallbackDescription', {
            name: bedroom,
            length: lengthLabel,
            width: widthLabel,
            height: heightLabel,
          })}
        />
      </div>

      <h3>{t('sectionHeading')}</h3>
      <p>{t('sectionCaption')}</p>
      {SECTIONS.map((section) => {
        const letter = t(`sectionLetters.${section}`);
        return (
          <div key={section} className={styles.fallback}>
            <RoomScene
              lengthCm={Math.round(ROOM.lengthM * 100)}
              widthCm={Math.round(ROOM.widthM * 100)}
              heightCm={Math.round(ROOM.heightM * 100)}
              lengthLabel={lengthLabel}
              widthLabel={widthLabel}
              heightLabel={heightLabel}
              section={section}
              sectionLabel={letter}
              description={t('sectionDescription', {
                name: bedroom,
                length: lengthLabel,
                width: widthLabel,
                height: heightLabel,
                letter,
                part: t(`sectionParts.${section}`),
              })}
            />
          </div>
        );
      })}
    </>
  );
}
