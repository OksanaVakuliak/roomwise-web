import styles from './SquaresLoader.module.css';

export type SquaresLoaderProps = {
  label: string;
};

const SQUARES = [0, 1, 2, 3, 4];

export function SquaresLoader({ label }: SquaresLoaderProps) {
  return (
    <div className={styles.root} role="progressbar" aria-label={label}>
      {SQUARES.map((index) => (
        <span key={index} className={styles.square} aria-hidden="true" />
      ))}
    </div>
  );
}
