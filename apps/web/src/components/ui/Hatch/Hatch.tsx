import { useId } from 'react';
import styles from './Hatch.module.css';

export type HatchMaterial =
  | 'wood'
  | 'glue'
  | 'cable'
  | 'screed'
  | 'concrete'
  | 'plaster'
  | 'putty'
  | 'paint'
  | 'tile'
  | 'gypsum'
  | 'insulation'
  | 'pipe'
  | 'air'
  | 'membrane'
  | 'brick';

export type HatchProps = {
  material: HatchMaterial;
};

const cableXs = [14, 44, 74, 104, 134, 164, 194];

function Pattern({
  material,
  id,
}: {
  material: Exclude<HatchMaterial, 'cable'>;
  id: string;
}) {
  if (material === 'wood') {
    return (
      <pattern id={id} width="34" height="7" patternUnits="userSpaceOnUse">
        <rect width="34" height="7" fill="var(--paper)" />
        <path d="M0 3.5H34" stroke="var(--wood)" strokeWidth="2.6" />
        <path d="M26 0v7" stroke="var(--line)" strokeWidth=".9" />
      </pattern>
    );
  }
  if (material === 'glue') {
    return (
      <pattern
        id={id}
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="6" height="6" fill="var(--paper)" />
        <path d="M0 0V6" stroke="var(--glue)" strokeWidth="1.7" />
      </pattern>
    );
  }
  if (material === 'screed') {
    return (
      <pattern id={id} width="9" height="9" patternUnits="userSpaceOnUse">
        <rect width="9" height="9" fill="var(--paper)" />
        <circle cx="2" cy="2" r="1" fill="var(--concrete)" />
        <circle cx="6.5" cy="5" r="1.3" fill="var(--concrete)" />
        <circle cx="3" cy="7.5" r=".8" fill="var(--concrete)" />
      </pattern>
    );
  }
  if (material === 'concrete') {
    return (
      <pattern
        id={id}
        width="10"
        height="10"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="10" height="10" fill="var(--paper)" />
        <path d="M0 0V10" stroke="var(--concrete)" strokeWidth="1.4" />
      </pattern>
    );
  }
  if (material === 'plaster') {
    return (
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="var(--paper)" />
        <circle cx="1.5" cy="1.5" r=".7" fill="var(--paint-2)" />
        <circle cx="4.5" cy="4.5" r=".7" fill="var(--paint-2)" />
      </pattern>
    );
  }
  if (material === 'putty') {
    return (
      <pattern id={id} width="8" height="4" patternUnits="userSpaceOnUse">
        <rect width="8" height="4" fill="var(--paper)" />
        <path d="M0 2H8" stroke="var(--paint-2)" strokeWidth="1" />
      </pattern>
    );
  }
  if (material === 'paint') {
    return (
      <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="var(--paint)" />
      </pattern>
    );
  }
  if (material === 'tile') {
    return (
      <pattern id={id} width="24" height="12" patternUnits="userSpaceOnUse">
        <rect width="24" height="12" fill="var(--fill-a)" />
        <path
          d="M0 .5H24M0 6.5H24M12 .5V6.5M0 6.5V12.5M24 6.5V12.5"
          stroke="var(--line-2)"
          strokeWidth="1"
          fill="none"
        />
      </pattern>
    );
  }
  if (material === 'gypsum') {
    return (
      <pattern
        id={id}
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="8" height="8" fill="var(--paper)" />
        <path d="M0 0V8M0 0H8" stroke="var(--paint-2)" strokeWidth="1.2" />
      </pattern>
    );
  }
  if (material === 'insulation') {
    return (
      <pattern id={id} width="16" height="12" patternUnits="userSpaceOnUse">
        <rect width="16" height="12" fill="var(--paper)" />
        <path
          d="M0 9L4 3L8 9L12 3L16 9"
          stroke="var(--glue)"
          strokeWidth="1.3"
          fill="none"
        />
      </pattern>
    );
  }
  if (material === 'pipe') {
    return (
      <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="var(--paper)" />
        <circle
          cx="12"
          cy="12"
          r="7"
          fill="none"
          stroke="var(--concrete)"
          strokeWidth="2.4"
        />
        <circle cx="12" cy="12" r="3" fill="var(--concrete)" />
      </pattern>
    );
  }
  if (material === 'air') {
    return (
      <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="var(--paper)" />
      </pattern>
    );
  }
  if (material === 'membrane') {
    return (
      <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="var(--paper)" />
        <path d="M0 4H8" stroke="var(--line)" strokeWidth="1.6" />
      </pattern>
    );
  }
  if (material === 'brick') {
    return (
      <pattern
        id={id}
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-45)"
      >
        <rect width="8" height="8" fill="var(--paper)" />
        <path d="M0 0V8" stroke="var(--line-2)" strokeWidth="1.4" />
      </pattern>
    );
  }
  return null;
}

export function Hatch({ material }: HatchProps) {
  const id = `hatch-${useId()}`;

  return (
    <svg
      className={styles.root}
      data-material={material}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {material === 'cable' ? (
        <>
          <rect width="100%" height="100%" fill="var(--paper)" />
          <g className={styles.dots} fill="var(--heat)">
            {cableXs.map((x) => (
              <circle key={x} cx={x} cy="50%" r="6" />
            ))}
          </g>
        </>
      ) : (
        <>
          <defs>
            <Pattern material={material} id={id} />
          </defs>
          <rect
            className={styles.fill}
            width="200%"
            height="200%"
            fill={`url(#${id})`}
          />
        </>
      )}
    </svg>
  );
}
