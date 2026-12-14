import { useCallback } from 'react';
import { cx } from '@/lib/cx';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import styles from './CutSwitch.module.css';

const CUT_SWITCH_VALUES = ['FLOOR', 'WALLS', 'CEILING'] as const;

export type CutSwitchValue = (typeof CUT_SWITCH_VALUES)[number];

export type CutSwitchProps = {
  label: string;
  value: CutSwitchValue;
  labels: Record<CutSwitchValue, string>;
  onValueChange: (value: CutSwitchValue) => void;
  className?: string;
};

const isCutSwitchValue = (value: string): value is CutSwitchValue =>
  CUT_SWITCH_VALUES.some((item) => item === value);

export function CutSwitch({
  label,
  value,
  labels,
  onValueChange,
  className,
}: CutSwitchProps) {
  const select = useCallback(
    (next: string) => {
      if (isCutSwitchValue(next)) {
        onValueChange(next);
      }
    },
    [onValueChange],
  );

  return (
    <div className={cx(styles.root, className)}>
      <SegmentedControl
        label={label}
        value={value}
        options={CUT_SWITCH_VALUES.map((item) => ({
          value: item,
          label: labels[item],
        }))}
        onValueChange={select}
      />
    </div>
  );
}
