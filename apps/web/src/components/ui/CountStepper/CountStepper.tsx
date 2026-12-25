'use client';

import { useCallback, useId } from 'react';
import { cx } from '@/lib/cx';
import { IconButton } from '../IconButton/IconButton';
import styles from './CountStepper.module.css';

export type CountStepperProps = {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  reason?: string;
  className?: string;
};

export function CountStepper({
  label,
  value,
  onValueChange,
  decreaseLabel,
  increaseLabel,
  min = 0,
  max,
  disabled = false,
  reason,
  className,
}: CountStepperProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const reasonId = `${id}-reason`;
  const classes = cx(styles.root, className);
  const atMin = disabled || value <= min;
  const atMax = disabled || (max !== undefined && value >= max);

  const handleDecrease = useCallback(() => {
    if (!atMin) onValueChange(value - 1);
  }, [atMin, onValueChange, value]);
  const handleIncrease = useCallback(() => {
    if (!atMax) onValueChange(value + 1);
  }, [atMax, onValueChange, value]);

  return (
    <div
      className={classes}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={reason ? reasonId : undefined}
    >
      <div className={styles.row}>
        <span id={labelId} className={styles.label}>
          {label}
        </span>
        <div className={styles.controls}>
          <IconButton
            icon="minus"
            label={decreaseLabel}
            aria-disabled={atMin || undefined}
            onClick={handleDecrease}
          />
          <output className={cx(styles.value, 'num')}>{value}</output>
          <IconButton
            icon="plus"
            label={increaseLabel}
            aria-disabled={atMax || undefined}
            onClick={handleIncrease}
          />
        </div>
      </div>
      <p id={reasonId} className={styles.reason} role="status">
        {reason}
      </p>
    </div>
  );
}
