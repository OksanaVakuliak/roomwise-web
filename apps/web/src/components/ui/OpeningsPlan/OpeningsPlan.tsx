'use client';

import type { PlacedOpening, RoomLayout } from '@roomwise/calc-engine';
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { cx } from '@/lib/cx';
import { RoomPlanDrawing } from '../RoomPlanDrawing/RoomPlanDrawing';
import styles from './OpeningsPlan.module.css';
import {
  dragTarget,
  nudgeDelta,
  type RoomSizeMm,
  wallLength,
  wallPoint,
} from './plan-drag';

type Wall = PlacedOpening['wall'];

export type OpeningTarget = { wall: Wall; offsetMm: number };

export type OpeningsPlanProps = {
  label: string;
  lengthCm: number;
  widthCm: number;
  layout: RoomLayout;
  selectedId: string | null;
  wallLabels: Record<Wall, string>;
  openingLabel: (opening: PlacedOpening) => string;
  distanceLabel: (mm: number) => string;
  onSelect: (clientId: string) => void;
  onMove: (clientId: string, target: OpeningTarget) => void;
  onMoveEnd: (clientId: string) => void;
  onMoveCancel: (clientId: string) => void;
  onNudge: (clientId: string, deltaMm: number) => void;
  className?: string;
};

type Drag = {
  pointerId: number;
  clientId: string;
  start: { x: number; y: number };
  target: OpeningTarget;
  widthMm: number;
  alongMm: number;
  grabMm: number;
  moving: boolean;
  listeners: AbortController;
};

type Callbacks = Pick<OpeningsPlanProps, 'onMoveEnd' | 'onMoveCancel'>;

const MOVE_THRESHOLD_PX = 4;
const WALLS: readonly Wall[] = ['A', 'B', 'C', 'D'];

function finishDrag(
  drag: RefObject<Drag | null>,
  callbacks: RefObject<Callbacks>,
  outcome: keyof Callbacks,
) {
  const active = drag.current;
  if (!active) {
    return;
  }
  drag.current = null;
  active.listeners.abort();
  if (active.moving) {
    callbacks.current[outcome](active.clientId);
  }
}

function pointInRoom(
  area: HTMLElement,
  size: RoomSizeMm,
  { clientX, clientY }: PointerEvent,
) {
  const box = area.getBoundingClientRect();
  return {
    x: Math.round(((clientX - box.left) / box.width) * size.length),
    y: Math.round(((clientY - box.top) / box.height) * size.width),
  };
}

function placement(size: RoomSizeMm, opening: PlacedOpening): CSSProperties {
  const { wall, offsetMm, widthMm } = opening;
  const centre = wallPoint(size, wall, offsetMm + widthMm / 2);
  const vertical = wall === 'A' || wall === 'C';
  return {
    '--x': centre.x / size.length,
    '--y': centre.y / size.width,
    '--span-x': vertical ? 0 : widthMm / size.length,
    '--span-y': vertical ? widthMm / size.width : 0,
  } as CSSProperties;
}

type OpeningHandleProps = {
  opening: PlacedOpening;
  label: string;
  pressed: boolean;
  size: RoomSizeMm;
  onPress: (
    event: PointerEvent<HTMLButtonElement>,
    opening: PlacedOpening,
  ) => void;
  onDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onRelease: (event: PointerEvent<HTMLButtonElement>) => void;
  onInterrupt: (event: PointerEvent<HTMLButtonElement>) => void;
  onChoose: (event: MouseEvent, clientId: string) => void;
  onArrow: (
    event: KeyboardEvent<HTMLButtonElement>,
    opening: PlacedOpening,
  ) => void;
};

function OpeningHandle({
  opening,
  label,
  pressed,
  size,
  onPress,
  onDrag,
  onRelease,
  onInterrupt,
  onChoose,
  onArrow,
}: OpeningHandleProps) {
  const { clientId, wall } = opening;
  const style = placement(size, opening);
  const press = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => onPress(event, opening),
    [onPress, opening],
  );
  const choose = useCallback(
    (event: MouseEvent) => onChoose(event, clientId),
    [onChoose, clientId],
  );
  const arrow = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => onArrow(event, opening),
    [onArrow, opening],
  );

  return (
    <>
      <button
        type="button"
        className={styles.hit}
        style={style}
        data-opening-id={clientId}
        data-wall={wall}
        aria-label={label}
        aria-pressed={pressed}
        onPointerDown={press}
        onPointerMove={onDrag}
        onPointerUp={onRelease}
        onPointerCancel={onInterrupt}
        onLostPointerCapture={onInterrupt}
        onClick={choose}
        onKeyDown={arrow}
      />
      <span className={styles.mark} style={style} aria-hidden="true" />
    </>
  );
}

export function OpeningsPlan({
  label,
  lengthCm,
  widthCm,
  layout,
  selectedId,
  wallLabels,
  openingLabel,
  distanceLabel,
  onSelect,
  onMove,
  onMoveEnd,
  onMoveCancel,
  onNudge,
  className,
}: OpeningsPlanProps) {
  const size = useMemo(
    () => ({ length: lengthCm * 10, width: widthCm * 10 }),
    [lengthCm, widthCm],
  );
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const pressed = useRef<string | null>(null);
  const callbacks = useRef<Callbacks>({ onMoveEnd, onMoveCancel });
  const selected = layout.openings.find(
    ({ clientId }) => clientId === selectedId,
  );

  useEffect(() => {
    callbacks.current = { onMoveEnd, onMoveCancel };
  });

  useEffect(() => () => finishDrag(drag, callbacks, 'onMoveCancel'), []);

  useEffect(() => {
    const active = drag.current;
    if (
      active &&
      !layout.openings.some(({ clientId }) => clientId === active.clientId)
    ) {
      finishDrag(drag, callbacks, 'onMoveCancel');
    }
  }, [layout]);

  const interrupt = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.pointerId === event.pointerId) {
      finishDrag(drag, callbacks, 'onMoveCancel');
    }
  }, []);

  const press = useCallback(
    (event: PointerEvent<HTMLButtonElement>, opening: PlacedOpening) => {
      if (!event.isPrimary || event.button !== 0 || !area.current) {
        return;
      }
      finishDrag(drag, callbacks, 'onMoveCancel');

      const { clientId, wall, offsetMm, widthMm } = opening;
      const { pointerId, clientX, clientY } = event;
      const point = pointInRoom(area.current, size, event);
      const along = {
        A: size.width - point.y,
        B: point.x,
        C: point.y,
        D: size.length - point.x,
      }[wall];
      const listeners = new AbortController();
      const options = { capture: true, signal: listeners.signal };

      document.addEventListener(
        'pointerdown',
        (other) => {
          if (other.pointerId !== pointerId) {
            finishDrag(drag, callbacks, 'onMoveCancel');
          }
        },
        options,
      );
      window.addEventListener(
        'keydown',
        (key) => {
          if (key.key === 'Escape' && drag.current?.moving) {
            key.preventDefault();
            finishDrag(drag, callbacks, 'onMoveCancel');
          }
        },
        options,
      );

      drag.current = {
        pointerId,
        clientId,
        start: { x: clientX, y: clientY },
        target: { wall, offsetMm },
        widthMm,
        alongMm: along,
        grabMm: along - offsetMm,
        moving: false,
        listeners,
      };
      pressed.current = clientId;
      event.currentTarget.setPointerCapture(pointerId);
      onSelect(clientId);
    },
    [size, onSelect],
  );

  const move = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const active = drag.current;
      if (active?.pointerId !== event.pointerId || !area.current) {
        return;
      }
      const travelled = Math.hypot(
        event.clientX - active.start.x,
        event.clientY - active.start.y,
      );
      if (!active.moving && travelled <= MOVE_THRESHOLD_PX) {
        return;
      }
      if (!active.moving) {
        const shown = layout.openings.find(
          ({ clientId }) => clientId === active.clientId,
        );
        if (!shown) {
          return;
        }
        const { wall, offsetMm, widthMm } = shown;
        active.target = { wall, offsetMm };
        active.widthMm = widthMm;
        active.grabMm = active.alongMm - offsetMm;
        active.moving = true;
      }

      const target = dragTarget({
        size,
        point: pointInRoom(area.current, size, event),
        current: { wall: active.target.wall, widthMm: active.widthMm },
        grabMm: active.grabMm,
      });
      if (target.wall !== active.target.wall) {
        active.grabMm = active.widthMm / 2;
      } else if (target.offsetMm === active.target.offsetMm) {
        return;
      }
      active.target = target;
      onMove(active.clientId, target);
    },
    [size, layout, onMove],
  );

  const release = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.pointerId === event.pointerId) {
      finishDrag(drag, callbacks, 'onMoveEnd');
    }
  }, []);

  const choose = useCallback(
    (event: MouseEvent, clientId: string) => {
      const alreadySelected = event.detail > 0 && pressed.current === clientId;
      pressed.current = null;
      if (!alreadySelected) {
        onSelect(clientId);
      }
    },
    [onSelect],
  );

  const arrow = useCallback(
    (
      event: KeyboardEvent<HTMLButtonElement>,
      { clientId, wall }: PlacedOpening,
    ) => {
      const { key, shiftKey, ctrlKey, altKey, metaKey } = event;
      const delta = nudgeDelta(wall, key, shiftKey);
      if (ctrlKey || altKey || metaKey || delta === null) {
        return;
      }
      event.preventDefault();
      if (drag.current?.moving) {
        return;
      }
      if (clientId !== selectedId) {
        onSelect(clientId);
      }
      onNudge(clientId, delta);
    },
    [selectedId, onSelect, onNudge],
  );

  function distances(opening: PlacedOpening) {
    const { wall, offsetMm, widthMm } = opening;
    const rest = wallLength(size, wall) - offsetMm - widthMm;
    return (
      <div className={styles.distances} data-wall={wall} aria-hidden="true">
        <span className={styles.distance}>{distanceLabel(offsetMm)}</span>
        <span className={styles.distance}>{distanceLabel(rest)}</span>
      </div>
    );
  }

  return (
    <div
      role="application"
      aria-label={label}
      className={cx(styles.root, className)}
      style={{ '--ratio': lengthCm / widthCm } as CSSProperties}
    >
      <div ref={area} className={styles.area} data-plan-area="">
        <RoomPlanDrawing
          length={lengthCm / 100}
          width={widthCm / 100}
          openings={layout.openings}
        />
        {layout.openings.map((opening) => {
          const { clientId } = opening;
          return (
            <OpeningHandle
              key={clientId}
              opening={opening}
              label={openingLabel(opening)}
              pressed={clientId === selectedId}
              size={size}
              onPress={press}
              onDrag={move}
              onRelease={release}
              onInterrupt={interrupt}
              onChoose={choose}
              onArrow={arrow}
            />
          );
        })}
      </div>
      {WALLS.map((wall) => (
        <span
          key={wall}
          className={styles.wall}
          data-wall={wall}
          aria-hidden="true"
        >
          {wallLabels[wall]}
        </span>
      ))}
      {selected && distances(selected)}
    </div>
  );
}
