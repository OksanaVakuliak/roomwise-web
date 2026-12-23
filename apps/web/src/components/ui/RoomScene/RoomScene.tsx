import { type CSSProperties, useId } from 'react';
import { cx } from '@/lib/cx';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden';
import { computeGeometry, type Label, type SectionKind } from './geometry';
import {
  drawOpenings,
  drawSkirting,
  type OpeningDrawing,
  type SceneOpening,
  type SceneSkirting,
  type Shape,
  type ShapeTone,
} from './openings';
import styles from './RoomScene.module.css';

export type { SceneOpening, SceneSkirting } from './openings';

export type SceneSurface =
  | {
      textureUrl: string;
      tileWidthMm: number;
      tileLengthMm: number;
      fallbackColor: string;
    }
  | { fallbackColor: string; textureUrl?: undefined };

export type SceneSurfaces = {
  floor?: SceneSurface;
  walls?: SceneSurface;
};

export type RoomSceneProps = {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  lengthLabel: string;
  widthLabel: string;
  heightLabel: string;
  description: string;
  size?: 'mobile' | 'desktop';
  fill?: boolean;
  surfaces?: SceneSurfaces;
  section?: SectionKind;
  sectionLabel?: string;
  openings?: SceneOpening[];
  skirting?: SceneSkirting | null;
  wallThicknessCm?: number;
};

const TONES: Record<ShapeTone, string> = {
  base: styles.revealSide,
  floorReveal: styles.revealFloor,
  void: styles.void,
  leaf: styles.leaf,
  frame: styles.frame,
  glass: styles.glass,
  line: styles.detail,
  handle: styles.handle,
  slab: styles.slab,
};

function ShapeList({
  shapes,
  wallFills = [],
}: {
  shapes: Shape[];
  wallFills?: string[];
}) {
  return shapes.map(({ tone, points, closed }) => {
    const Tag = closed ? 'polygon' : 'polyline';
    const key = `${tone}:${points}`;
    const reveal = tone === 'base' || tone === 'floorReveal';
    if (!reveal || wallFills.length === 0) {
      return <Tag key={key} className={TONES[tone]} points={points} />;
    }
    return (
      <g key={key} data-reveal="">
        {wallFills.map((fill) => (
          <polygon key={fill} points={points} fill={fill} />
        ))}
        <polygon
          className={tone === 'base' ? styles.shade : styles.detail}
          points={points}
        />
      </g>
    );
  });
}

function OpeningMark({
  drawing,
  clipId,
  wallFills,
}: {
  drawing: OpeningDrawing;
  clipId: string;
  wallFills: string[];
}) {
  return (
    <g data-opening={drawing.kind} data-wall={drawing.wall}>
      {drawing.inside.length > 0 ? (
        <>
          <clipPath id={clipId}>
            <polygon points={drawing.hole} />
          </clipPath>
          <g clipPath={`url(#${clipId})`}>
            <ShapeList shapes={drawing.inside} wallFills={wallFills} />
          </g>
        </>
      ) : null}
      <ShapeList shapes={[drawing.outline]} />
    </g>
  );
}

export function RoomScene({
  lengthCm,
  widthCm,
  heightCm,
  lengthLabel,
  widthLabel,
  heightLabel,
  description,
  size = 'mobile',
  fill = false,
  surfaces,
  section,
  sectionLabel,
  openings = [],
  skirting,
  wallThicknessCm = 0,
}: RoomSceneProps) {
  const descriptionId = useId();
  const patternPrefix = useId();
  const geometry = computeGeometry(lengthCm, widthCm, heightCm, section);
  const { backLeft } = geometry;
  const room = { lengthCm, widthCm, heightCm };
  const strips = skirting ? drawSkirting(room, skirting) : [];
  const drawings = drawOpenings(room, openings, wallThicknessCm);

  const labels: { label: Label; text: string; className: string }[] = [
    { label: geometry.width, text: widthLabel, className: styles.dim },
    { label: geometry.length, text: lengthLabel, className: styles.dim },
    { label: geometry.height, text: heightLabel, className: styles.dim },
  ];
  if (geometry.cut && sectionLabel) {
    for (const label of geometry.cut.labels) {
      labels.push({ label, text: sectionLabel, className: styles.cutmark });
    }
  }

  const faces: {
    key: string;
    surface: SceneSurface | undefined;
    points: string;
    transform: string;
    shaded: boolean;
  }[] = [
    {
      key: 'floor',
      surface: surfaces?.floor,
      points: geometry.floor,
      transform: geometry.floorTransform,
      shaded: false,
    },
    {
      key: 'rightWall',
      surface: surfaces?.walls,
      points: geometry.rightWall,
      transform: geometry.rightWallTransform,
      shaded: false,
    },
    {
      key: 'leftWall',
      surface: surfaces?.walls,
      points: geometry.leftWall,
      transform: geometry.leftWallTransform,
      shaded: true,
    },
  ];

  const wallFills = (wall: OpeningDrawing['wall']) => {
    if (!surfaces?.walls) return [];
    const { fallbackColor, textureUrl } = surfaces.walls;
    const face = wall === 'A' ? 'leftWall' : 'rightWall';
    return textureUrl === undefined
      ? [fallbackColor]
      : [fallbackColor, `url(#${patternPrefix}-${face})`];
  };

  return (
    <div className={cx(styles.root, styles[size], fill && styles.fill)}>
      <VisuallyHidden>
        <span id={descriptionId}>{description}</span>
      </VisuallyHidden>
      <div
        className={styles.scene}
        role="img"
        aria-labelledby={descriptionId}
        style={{ '--scene-ratio': geometry.aspectRatio } as CSSProperties}
      >
        <svg
          className={styles.svg}
          viewBox={geometry.viewBox}
          aria-hidden="true"
          focusable="false"
        >
          <polygon className={styles.floor} points={geometry.floor} />
          <polygon className={styles.wall} points={geometry.rightWall} />
          <polygon className={styles.wallShade} points={geometry.leftWall} />
          {faces.map(({ key, surface, points, transform, shaded }) => {
            if (!surface) {
              return null;
            }
            if (surface.textureUrl === undefined) {
              return (
                <g key={key} data-surface={key}>
                  <polygon points={points} fill={surface.fallbackColor} />
                  {shaded ? (
                    <polygon className={styles.shade} points={points} />
                  ) : null}
                </g>
              );
            }
            const patternId = `${patternPrefix}-${key}`;
            const isFloor = key === 'floor';
            const across = geometry.tileUnit(
              isFloor ? surface.tileLengthMm : surface.tileWidthMm,
            );
            const down = geometry.tileUnit(
              isFloor ? surface.tileWidthMm : surface.tileLengthMm,
            );
            return (
              <g key={key} data-surface={key}>
                <defs>
                  <pattern
                    id={patternId}
                    width={across}
                    height={down}
                    patternUnits="userSpaceOnUse"
                    patternTransform={transform}
                  >
                    <image
                      href={surface.textureUrl}
                      width={across}
                      height={down}
                      preserveAspectRatio="none"
                    />
                  </pattern>
                </defs>
                <polygon points={points} fill={surface.fallbackColor} />
                <polygon points={points} fill={`url(#${patternId})`} />
                {shaded ? (
                  <polygon className={styles.shade} points={points} />
                ) : null}
              </g>
            );
          })}
          {strips.length > 0 ? (
            <g data-skirting="">
              {strips.map(({ key, points }) => (
                <polygon
                  key={key}
                  className={styles.skirting}
                  points={points}
                />
              ))}
            </g>
          ) : null}
          {drawings.map((drawing) => (
            <OpeningMark
              key={drawing.id}
              drawing={drawing}
              clipId={`${patternPrefix}-hole-${drawing.id}`}
              wallFills={wallFills(drawing.wall)}
            />
          ))}
          {drawings.map(({ id, front }) =>
            front.length > 0 ? (
              <g key={id} data-front="">
                <ShapeList shapes={front} />
              </g>
            ) : null,
          )}
          <polyline className={styles.outline} points={geometry.outline} />
          <polyline className={styles.outline} points={geometry.edges} />
          <line className={styles.outline} {...backLeft} />
          {geometry.dimensionPaths.map((path) => (
            <path key={path} className={styles.dimension} d={path} />
          ))}
          {geometry.cut ? (
            <>
              <line className={styles.cutLine} {...geometry.cut.line} />
              <path className={styles.cutTicks} d={geometry.cut.ticks} />
            </>
          ) : null}
        </svg>
        {labels.map(({ label, text, className }) => {
          const { left, top } = geometry.place(label);
          const style = {
            '--x': left,
            '--y': top,
            '--rotation': `${label.rotation}deg`,
          } as CSSProperties;
          return (
            <span
              key={`${label.x}:${label.y}`}
              className={className}
              style={style}
              aria-hidden="true"
            >
              {text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
