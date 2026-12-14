import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './HomeWrap.module.css';

export type HomeWrapProps = {
  className?: string;
  children: ReactNode;
};

export function HomeWrap({ className, children }: HomeWrapProps) {
  return <div className={cx(styles.root, className)}>{children}</div>;
}
