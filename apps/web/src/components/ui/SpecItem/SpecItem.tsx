'use client';

import { type ReactNode, useCallback, useId, useState } from 'react';
import { cx } from '@/lib/cx';
import { Collapse } from '../Collapse/Collapse';
import { DisclosureButton } from '../DisclosureButton/DisclosureButton';
import { PickedBadge } from '../PickedBadge/PickedBadge';
import {
  SpecComponents,
  type SpecComponentsItem,
} from '../SpecComponents/SpecComponents';
import styles from './SpecItem.module.css';

export type SpecItemFit = 'ok' | 'no';

export type SpecItemTag = { kind: 'ok' | 'bad'; label: ReactNode };

export type SpecItemProps = {
  size?: 'mobile' | 'desktop';
  image: ReactNode;
  name: ReactNode;
  brand?: ReactNode;
  dimensions?: ReactNode;
  color?: ReactNode;
  fit?: SpecItemFit;
  fitLabel?: ReactNode;
  tag?: SpecItemTag;
  components?: readonly SpecComponentsItem[];
  warning?: ReactNode;
  unavailable?: boolean;
  unavailableLabel?: ReactNode;
  selected?: boolean;
  pickedLabel: ReactNode;
  price: ReactNode;
  unit?: ReactNode;
  roomCost?: ReactNode;
  roomCostLabel?: ReactNode;
  actions?: ReactNode;
  showDetailsLabel?: string;
  hideDetailsLabel?: string;
};

function RoomCost({ value, label }: { value: ReactNode; label?: ReactNode }) {
  return (
    <span className={`${styles.roomCost} num`}>
      {label ? <span className={styles.roomCostLabel}>{label}</span> : null}
      {value}
    </span>
  );
}

export function SpecItem({
  size = 'mobile',
  image,
  name,
  brand,
  dimensions,
  color,
  fit,
  fitLabel,
  tag,
  components,
  warning,
  unavailable = false,
  unavailableLabel,
  selected = false,
  pickedLabel,
  price,
  unit,
  roomCost,
  roomCostLabel,
  actions,
  showDetailsLabel,
  hideDetailsLabel,
}: SpecItemProps) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((current) => !current), []);
  const detailsId = useId();
  const classes = cx(
    styles.root,
    styles[size],
    unavailable && styles.unavailable,
  );

  const collapsible =
    showDetailsLabel !== undefined &&
    hideDetailsLabel !== undefined &&
    Boolean(brand || dimensions || color || components || roomCost);

  const extra = (
    <>
      {brand || dimensions || color ? (
        <span className={styles.details}>
          {brand ? <span className={styles.brand}>{brand}</span> : null}
          {dimensions || color ? (
            <span>
              {dimensions}
              {dimensions && color ? ', ' : null}
              {color}
            </span>
          ) : null}
        </span>
      ) : null}
      {components ? <SpecComponents items={components} /> : null}
    </>
  );

  return (
    <div className={classes}>
      {selected ? <span className={styles.bar} aria-hidden="true" /> : null}
      <div className={styles.grid}>
        <div className={styles.media}>
          <span className={styles.image} aria-hidden="true">
            {image}
          </span>
          <span className={styles.picked}>
            {selected ? <PickedBadge>{pickedLabel}</PickedBadge> : null}
          </span>
        </div>
        <div className={styles.body}>
          <span className={styles.name}>{name}</span>
          {collapsible ? null : <>{extra}</>}
          {fit && fitLabel ? (
            <span className={cx(styles.fit, styles[fit])}>{fitLabel}</span>
          ) : null}
          {tag ? (
            <span className={cx(styles.fit, styles[tag.kind])}>
              {tag.label}
            </span>
          ) : null}
          {warning ? <span className={styles.warning}>{warning}</span> : null}
          {unavailable && unavailableLabel ? (
            <span className={styles.unavailableNote}>{unavailableLabel}</span>
          ) : null}
        </div>
        <span className={`${styles.price} num`}>
          {price}
          {unit ? <span className={styles.unit}>{unit}</span> : null}
          {collapsible || !roomCost ? null : (
            <RoomCost value={roomCost} label={roomCostLabel} />
          )}
        </span>
        {actions || collapsible ? (
          <div className={cx(styles.actions, collapsible && styles.inline)}>
            {actions}
            {collapsible ? (
              <DisclosureButton
                className={styles.toggle}
                expanded={open}
                controls={detailsId}
                label={open ? hideDetailsLabel : showDetailsLabel}
                onClick={toggle}
              />
            ) : null}
          </div>
        ) : null}
        {collapsible ? (
          <Collapse id={detailsId} open={open} className={styles.collapse}>
            <div className={styles.extra}>
              {extra}
              {roomCost ? (
                <RoomCost value={roomCost} label={roomCostLabel} />
              ) : null}
            </div>
          </Collapse>
        ) : null}
      </div>
    </div>
  );
}
