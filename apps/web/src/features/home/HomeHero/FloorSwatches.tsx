import { useCallback, useId } from 'react';
import { cx } from '@/lib/cx';
import { WoodPattern } from '../FloorPattern/FloorPattern';
import {
  FLOOR_MATERIALS,
  type FloorMaterial,
} from '../FloorPattern/floor-materials';
import styles from './FloorSwatches.module.css';

export type FloorSwatchesProps = {
  legend: string;
  value: FloorMaterial;
  names: Record<FloorMaterial, string>;
  prices: Record<FloorMaterial, string>;
  onChange: (material: FloorMaterial) => void;
  className?: string;
};

function Chip({ material }: { material: FloorMaterial }) {
  const patternId = useId();

  return (
    <svg
      className={styles.chip}
      viewBox="0 0 104 24"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <WoodPattern id={patternId} material={material} scale={40} />
      </defs>
      <rect width="104" height="24" fill={`url(#${patternId})`} />
    </svg>
  );
}

type OptionProps = {
  material: FloorMaterial;
  group: string;
  checked: boolean;
  name: string;
  price: string;
  onChange: (material: FloorMaterial) => void;
};

function Option({
  material,
  group,
  checked,
  name,
  price,
  onChange,
}: OptionProps) {
  const change = useCallback(() => onChange(material), [onChange, material]);

  return (
    <label className={styles.option}>
      <input
        className={styles.input}
        type="radio"
        name={group}
        checked={checked}
        onChange={change}
      />
      <span className={styles.body}>
        <Chip material={material} />
        <span className={styles.name}>{name}</span>
        <span className={`${styles.price} num`}>{price}</span>
      </span>
    </label>
  );
}

export function FloorSwatches({
  legend,
  value,
  names,
  prices,
  onChange,
  className,
}: FloorSwatchesProps) {
  const group = useId();

  return (
    <fieldset className={cx(styles.root, className)}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {FLOOR_MATERIALS.map((material) => (
          <Option
            key={material}
            material={material}
            group={group}
            checked={value === material}
            name={names[material]}
            price={prices[material]}
            onChange={onChange}
          />
        ))}
      </div>
    </fieldset>
  );
}
