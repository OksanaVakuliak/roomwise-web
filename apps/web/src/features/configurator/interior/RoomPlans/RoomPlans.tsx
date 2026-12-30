import type { RoomLayout } from '@roomwise/calc-engine';
import { useCallback } from 'react';
import { RoomPlan } from '@/components/ui';
import { cx } from '@/lib/cx';
import { type LayoutRoom, useRoomLayout } from '@/lib/elements/room-layout';
import styles from './RoomPlans.module.css';

export type RoomPlansItemBase = {
  clientId: string;
  name: string;
  details: string;
  lengthCm: number;
  widthCm: number;
};

export type RoomPlansItem = RoomPlansItemBase &
  (
    | { room: LayoutRoom; layout?: never }
    | { layout: RoomLayout | null; room?: never }
  );

export type RoomPlansProps = {
  label: string;
  items: readonly RoomPlansItem[];
  value: string;
  size: 'mobile' | 'desktop';
  wrap?: boolean;
  onValueChange: (clientId: string) => void;
};

type RoomPlansEntryProps = {
  item: RoomPlansItemBase;
  layout: RoomLayout | null;
  current: boolean;
  size: RoomPlansProps['size'];
  onValueChange: (clientId: string) => void;
};

function RoomPlansEntry({
  item,
  layout,
  current,
  size,
  onValueChange,
}: RoomPlansEntryProps) {
  const { clientId } = item;
  const select = useCallback(
    () => onValueChange(clientId),
    [clientId, onValueChange],
  );

  return (
    <RoomPlan
      name={item.name}
      details={item.details}
      lengthCm={item.lengthCm}
      widthCm={item.widthCm}
      layout={layout}
      size={size}
      state={current ? 'current' : 'default'}
      onClick={select}
    />
  );
}

type LiveRoomPlansEntryProps = Omit<RoomPlansEntryProps, 'layout'> & {
  room: LayoutRoom;
};

function LiveRoomPlansEntry({ room, ...props }: LiveRoomPlansEntryProps) {
  const layout = useRoomLayout(room);
  return <RoomPlansEntry {...props} layout={layout} />;
}

export function RoomPlans({
  label,
  items,
  value,
  size,
  wrap = false,
  onValueChange,
}: RoomPlansProps) {
  return (
    <div
      className={cx(styles.root, wrap && styles.wrap)}
      role="group"
      aria-label={label}
    >
      {items.map((item) => {
        const props = {
          item,
          current: item.clientId === value,
          size,
          onValueChange,
        };
        return item.room ? (
          <LiveRoomPlansEntry key={item.clientId} room={item.room} {...props} />
        ) : (
          <RoomPlansEntry
            key={item.clientId}
            layout={item.layout ?? null}
            {...props}
          />
        );
      })}
    </div>
  );
}
