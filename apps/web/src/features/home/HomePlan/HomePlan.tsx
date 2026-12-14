'use client';

import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useMemo,
} from 'react';
import { cx } from '@/lib/cx';
import { TilePattern, WoodPattern } from '../FloorPattern/FloorPattern';
import type { FloorMaterial } from '../FloorPattern/floor-materials';
import styles from './HomePlan.module.css';
import { buildPlanGeometry, fixed } from './plan-geometry';
import type { PlanLayout } from './plan-layout';

export type PlanRoomLabel = {
  lines: readonly string[];
  ariaLabel?: string;
};

export type HomePlanProps = {
  layout: PlanLayout;
  material: FloorMaterial;
  labels?: Readonly<Record<string, PlanRoomLabel>>;
  widthLabel?: string;
  heightLabel?: string;
  interactive?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
  fixtures?: ReactNode;
  className?: string;
};

const LINE_HEIGHT = 14;
const PLATE_PADDING = 9;
const PLATE_SHIFT = 2;

type PlateProps = {
  centerX: number;
  centerY: number;
  width: number;
  detail: number;
  lines: readonly string[];
};

function Plate({ centerX, centerY, width, detail, lines }: PlateProps) {
  const lineHeight = LINE_HEIGHT * detail;
  const height = lines.length * lineHeight + PLATE_PADDING;
  const top = centerY - height / 2;

  return (
    <>
      <rect
        className={styles.plate}
        x={fixed(centerX - width / 2)}
        y={fixed(top)}
        width={fixed(width)}
        height={fixed(height)}
      />
      {lines.map((line, index) => (
        <text
          key={line}
          className={index === 0 ? styles.name : styles.detail}
          x={fixed(centerX)}
          y={fixed(top + 4.5 + lineHeight * (index + 0.78))}
          textAnchor="middle"
        >
          {line}
        </text>
      ))}
    </>
  );
}

export function HomePlan({
  layout,
  material,
  labels,
  widthLabel,
  heightLabel,
  interactive = false,
  selectedId = null,
  onSelect,
  ariaLabel,
  fixtures,
  className,
}: HomePlanProps) {
  const uid = useId();
  const woodId = `${uid}-wood`;
  const tileId = `${uid}-tile`;
  const arrowId = `${uid}-arrow`;
  const geometry = useMemo(() => buildPlanGeometry(layout), [layout]);
  const { detail, dimensions } = geometry;
  const { scale } = layout.view;
  const shift = interactive ? PLATE_SHIFT : 0;

  const fillOf = (floor: string) => {
    if (floor === 'wood') {
      return `url(#${woodId})`;
    }
    return floor === 'tile' ? `url(#${tileId})` : undefined;
  };

  const select = (id: string) => () => onSelect?.(id);
  const press = (id: string) => (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect?.(id);
    }
  };

  const rootStyle = { '--k': detail } as CSSProperties;
  const a11y = interactive
    ? ({ role: 'group', 'aria-label': ariaLabel } as const)
    : ({ 'aria-hidden': true } as const);

  return (
    <svg
      className={cx(styles.root, interactive && styles.animated, className)}
      viewBox={geometry.viewBox}
      style={rootStyle}
      {...a11y}
    >
      <defs>
        <marker
          id={arrowId}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="9"
          markerHeight="9"
          orient="auto-start-reverse"
        >
          <path
            d="M0 1L10 5L0 9"
            fill="none"
            stroke="var(--line)"
            strokeWidth="1.4"
          />
        </marker>
        <WoodPattern id={woodId} material={material} scale={scale} />
        <TilePattern id={tileId} scale={scale} />
      </defs>
      {geometry.rooms.map((room) => {
        const label = labels?.[room.id];
        const plate = label ? (
          <g className={styles.late}>
            <Plate
              centerX={room.centerX}
              centerY={room.centerY + shift}
              width={room.plateWidth}
              detail={detail}
              lines={label.lines}
            />
          </g>
        ) : null;
        const floor = (
          <rect
            className={cx(styles.floor, room.floor === 'paint' && styles.paint)}
            x={fixed(room.x)}
            y={fixed(room.y)}
            width={fixed(room.width)}
            height={fixed(room.height)}
            fill={fillOf(room.floor)}
          />
        );

        if (!interactive) {
          return (
            <g key={room.id}>
              {floor}
              {plate}
            </g>
          );
        }

        const selected = selectedId === room.id;
        return (
          <g
            key={room.id}
            className={cx(styles.room, selected && styles.on)}
            role="button"
            tabIndex={0}
            aria-label={label?.ariaLabel}
            aria-pressed={selected}
            onClick={select(room.id)}
            onKeyDown={press(room.id)}
          >
            {floor}
            <rect
              className={styles.highlight}
              x={fixed(room.x + 5)}
              y={fixed(room.y + 5)}
              width={fixed(room.width - 10)}
              height={fixed(room.height - 10)}
            />
            {plate}
          </g>
        );
      })}
      {fixtures ? (
        <g className={cx(styles.late, styles.static)}>{fixtures}</g>
      ) : null}
      <g className={styles.static}>
        {geometry.walls.map((wall, index) => (
          <path
            key={wall.d}
            className={cx(
              styles.wall,
              wall.exterior ? styles.outer : styles.inner,
            )}
            pathLength="1"
            d={wall.d}
            style={
              { '--d': `${(0.05 + index * 0.12).toFixed(2)}s` } as CSSProperties
            }
          />
        ))}
      </g>
      <g className={cx(styles.late, styles.door, styles.static)}>
        {geometry.doors.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className={cx(styles.late, styles.window, styles.static)}>
        {geometry.windows.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className={cx(styles.late, styles.dimensions, styles.static)}>
        <path
          d={dimensions.topLine}
          markerStart={`url(#${arrowId})`}
          markerEnd={`url(#${arrowId})`}
        />
        <path d={dimensions.topTicks} />
        <path
          d={dimensions.leftLine}
          markerStart={`url(#${arrowId})`}
          markerEnd={`url(#${arrowId})`}
        />
        <path d={dimensions.leftTicks} />
        {widthLabel ? (
          <text
            className={styles.dimension}
            x={fixed(dimensions.topLabel.x)}
            y={fixed(dimensions.topLabel.y)}
            textAnchor="middle"
          >
            {widthLabel}
          </text>
        ) : null}
        {heightLabel ? (
          <text
            className={styles.dimension}
            x={fixed(dimensions.leftLabel.x)}
            y={fixed(dimensions.leftLabel.y)}
            textAnchor="middle"
            transform={`rotate(-90 ${fixed(dimensions.leftLabel.x)} ${fixed(dimensions.leftLabel.y)})`}
          >
            {heightLabel}
          </text>
        ) : null}
      </g>
    </svg>
  );
}
