'use client';

import type { RoomLayout } from '@roomwise/calc-engine';
import {
  type KeyboardEvent,
  type MutableRefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import type {
  DimensionLabel,
  RoomSceneController,
} from '@/lib/room-3d/engine/controller';
import { layoutFinishes } from '@/lib/room-3d/finishes';
import type { DimensionKey } from '@/lib/room-3d/geometry';
import type {
  RoomSceneInput,
  SceneColors,
  SceneStatus,
} from '@/lib/room-3d/types';
import { loadRoomEngine } from './load-engine';
import styles from './RoomCanvas.module.css';

export type RoomCanvasProps = {
  input: RoomSceneInput;
  layout?: RoomLayout | null;
  colors: SceneColors;
  reducedMotion: boolean;
  pageScroll?: boolean;
  onStatus: (status: SceneStatus) => void;
  label: string;
  roleDescription: string;
  describedBy?: string;
  controllerRef?: MutableRefObject<RoomSceneController | null>;
  dimensionLabels?: Record<DimensionKey, string>;
};

const DIMENSION_KEYS: DimensionKey[] = ['length', 'width', 'height'];

export function RoomCanvas({
  input,
  layout = null,
  colors,
  reducedMotion,
  pageScroll = false,
  onStatus,
  label,
  roleDescription,
  describedBy,
  controllerRef,
  dimensionLabels,
}: RoomCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<RoomSceneController | null>(null);
  const latest = useRef({
    input,
    layout,
    colors,
    reducedMotion,
    pageScroll,
    onStatus,
  });

  useLayoutEffect(() => {
    latest.current = {
      input,
      layout,
      colors,
      reducedMotion,
      pageScroll,
      onStatus,
    };
    const controller = instanceRef.current;
    if (!controller) return;
    controller.setLayout(layout);
    controller.setInput(input);
    controller.setColors(colors);
    controller.setReducedMotion(reducedMotion);
    controller.setPageScroll(pageScroll);
  }, [input, layout, colors, reducedMotion, pageScroll, onStatus]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let controller: RoomSceneController | null = null;
    let resizeObserver: ResizeObserver | undefined;
    let intersectionObserver: IntersectionObserver | undefined;
    let intersecting = true;

    const showLabels = (labels: DimensionLabel[]) => {
      for (const key of DIMENSION_KEYS) {
        const span = container.querySelector<HTMLSpanElement>(
          `[data-dimension="${key}"]`,
        );
        if (!span) continue;
        const label = labels.find((item) => item.key === key);
        if (label) {
          span.style.setProperty('--x', `${label.x}px`);
          span.style.setProperty('--y', `${label.y}px`);
        }
        span.dataset.visible = String(label !== undefined);
      }
    };

    const updateActive = () =>
      controller?.setActive(
        intersecting && document.visibilityState === 'visible',
      );

    latest.current.onStatus('loading');

    void loadRoomEngine()
      .then(
        ({ createRoomSceneController }) => {
          if (cancelled) return;
          controller = createRoomSceneController({
            reducedMotion: latest.current.reducedMotion,
            onStatus: (status) => latest.current.onStatus(status),
            onDimensionLabels: showLabels,
          });
          instanceRef.current = controller;
          if (controllerRef) controllerRef.current = controller;
          controller.mount(container);
          controller.setColors(latest.current.colors);
          controller.setLayout(latest.current.layout);
          controller.setInput(latest.current.input);
          controller.setPageScroll(latest.current.pageScroll);

          if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(([entry]) => {
              if (!entry) return;
              const { width, height } = entry.contentRect;
              controller?.resize(width, height);
            });
            resizeObserver.observe(container);
          }
          if (typeof IntersectionObserver !== 'undefined') {
            intersectionObserver = new IntersectionObserver(([entry]) => {
              if (!entry) return;
              intersecting = entry.isIntersecting;
              updateActive();
            });
            intersectionObserver.observe(container);
          }
          document.addEventListener('visibilitychange', updateActive);
          updateActive();
        },
        () => {
          if (!cancelled) latest.current.onStatus('lost');
        },
      )
      .catch(() => {
        if (!cancelled) latest.current.onStatus('error');
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', updateActive);
      controller?.dispose();
      showLabels([]);
      instanceRef.current = null;
      if (controllerRef) controllerRef.current = null;
    };
  }, [controllerRef]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (instanceRef.current?.handleKey(event.key)) event.preventDefault();
  }, []);

  return (
    <div
      ref={containerRef}
      className={styles.root}
      role="group"
      aria-roledescription={roleDescription}
      aria-label={label}
      aria-describedby={describedBy}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-page-scroll={pageScroll}
      data-openings={layout?.openings.length ?? 0}
      data-finishes={layoutFinishes(layout)}
    >
      {dimensionLabels
        ? DIMENSION_KEYS.map((key) => (
            <span
              key={key}
              data-dimension={key}
              className={styles.dimensionLabel}
              data-visible="false"
              aria-hidden="true"
            >
              {dimensionLabels[key]}
            </span>
          ))
        : null}
    </div>
  );
}
