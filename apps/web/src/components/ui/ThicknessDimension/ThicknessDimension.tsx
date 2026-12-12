import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './ThicknessDimension.module.css';

export type ThicknessDimensionProps = {
  label: ReactNode;
  size?: 'mobile' | 'desktop';
  children: ReactNode;
};

export function ThicknessDimension({
  label,
  size = 'mobile',
  children,
}: ThicknessDimensionProps) {
  return (
    <div className={cx(styles.root, styles[size])}>
      <div className={styles.bracket}>
        <span className={cx(styles.tick, styles.top)} aria-hidden="true" />
        <span className={cx(styles.tick, styles.bottom)} aria-hidden="true" />
        <span className={styles.label}>{label}</span>
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
