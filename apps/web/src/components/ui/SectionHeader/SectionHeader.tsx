import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './SectionHeader.module.css';

export type SectionHeaderProps = {
  id?: string;
  level?: 2 | 3 | 4;
  size?: 'mobile' | 'desktop';
  title: ReactNode;
  note?: ReactNode;
  noteAlign?: 'start' | 'end';
  amount?: ReactNode;
};

export function SectionHeader({
  id,
  level = 2,
  size = 'mobile',
  title,
  note,
  noteAlign = 'end',
  amount,
}: SectionHeaderProps) {
  const Heading = `h${level}` as const;

  return (
    <div className={cx(styles.root, styles[size])}>
      <Heading id={id} className={styles.title}>
        {title}
      </Heading>
      {note ? (
        <span
          className={cx(styles.note, noteAlign === 'start' && styles.noteStart)}
        >
          {note}
        </span>
      ) : null}
      {amount ? <span className={`${styles.amount} num`}>{amount}</span> : null}
    </div>
  );
}
