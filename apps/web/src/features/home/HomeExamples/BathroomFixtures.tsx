import { fixed } from '../HomePlan/plan-geometry';
import type { PlanView } from '../HomePlan/plan-layout';
import styles from './BathroomFixtures.module.css';

export function BathroomFixtures({ view }: { view: PlanView }) {
  const { scale } = view;
  const x = (meters: number) => fixed(view.originX + scale * meters);
  const y = (meters: number) => fixed(view.originY + scale * meters);
  const size = (meters: number) => fixed(scale * meters);

  return (
    <>
      <rect
        className={styles.fixture}
        x={x(0.08)}
        y={y(0.08)}
        width={size(1.7)}
        height={size(0.7)}
        rx={size(0.1)}
      />
      <rect
        className={styles.fixture}
        x={x(0.14)}
        y={y(0.14)}
        width={size(1.58)}
        height={size(0.58)}
        rx={size(0.2)}
      />
      <circle
        className={styles.fixture}
        cx={x(0.32)}
        cy={y(0.43)}
        r={size(0.04)}
      />
      <rect
        className={styles.fixture}
        x={x(0.55)}
        y={y(1.52)}
        width={size(0.4)}
        height={size(0.2)}
      />
      <path
        className={styles.fixture}
        d={`M${x(0.6)} ${y(1.52)}C${x(0.6)} ${y(1.05)} ${x(0.9)} ${y(1.05)} ${x(0.9)} ${y(1.52)}Z`}
      />
      <rect
        className={styles.fixture}
        x={x(1.12)}
        y={y(1.32)}
        width={size(0.5)}
        height={size(0.4)}
        rx={size(0.06)}
      />
      <ellipse
        className={styles.fixture}
        cx={x(1.37)}
        cy={y(1.54)}
        rx={size(0.17)}
        ry={size(0.11)}
      />
    </>
  );
}
