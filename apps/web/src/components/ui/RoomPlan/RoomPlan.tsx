import type { RoomLayout } from '@roomwise/calc-engine';
import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import { cx } from '@/lib/cx';
import { RoomPlanDrawing } from '../RoomPlanDrawing/RoomPlanDrawing';
import styles from './RoomPlan.module.css';

export type RoomPlanProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'type'
> & {
  name: string;
  details: string;
  lengthCm: number;
  widthCm: number;
  layout?: RoomLayout | null;
  state?: 'default' | 'current';
  size?: 'mobile' | 'desktop';
};

const NO_OPENINGS: RoomLayout['openings'] = [];

export function RoomPlan({
  name,
  details,
  lengthCm,
  widthCm,
  layout,
  state = 'default',
  size = 'mobile',
  className,
  ...rest
}: RoomPlanProps) {
  const current = state === 'current';
  const classes = cx(
    styles.root,
    styles[size],
    current && styles.current,
    className,
  );
  const sketchStyle = {
    '--room-length': lengthCm / 100,
    '--room-width': widthCm / 100,
  } as CSSProperties;

  return (
    <button
      {...rest}
      type="button"
      className={classes}
      aria-current={current ? 'true' : undefined}
    >
      <span className={styles.sketch} style={sketchStyle} aria-hidden="true">
        <RoomPlanDrawing
          length={lengthCm / 100}
          width={widthCm / 100}
          openings={layout?.openings ?? NO_OPENINGS}
        />
      </span>
      <span className={styles.name}>{name}</span>
      <span>{details}</span>
    </button>
  );
}
