import type { PlacedOpening, RoomElement } from '@roomwise/calc-engine';
import { useCallback, useRef, useState } from 'react';
import type { OpeningTarget } from '@/components/ui';
import { useElementCatalog } from '@/lib/api/elements';
import type { DraftRoom } from '@/lib/draft/schema';
import {
  baseElements,
  moveOpening,
  openingSizes,
  resizeOpening,
  type SizeResult,
  setBottom,
} from '@/lib/elements/place';
import { roomLayout, useRoomLayout } from '@/lib/elements/room-layout';
import { useDraft } from '@/stores/draft';
import { CM_MM } from './use-centimetres';

type Wall = PlacedOpening['wall'];

type Preview = { room: DraftRoom; elements: RoomElement[] };

export type DistanceResult =
  | { ok: true }
  | { ok: false; nearestMm: number | null };

export function useOpeningsEditor(room: DraftRoom) {
  const { data: catalog, isError, refetch } = useElementCatalog();
  const setRoomElements = useDraft((state) => state.setRoomElements);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const previewRef = useRef<Preview | null>(null);
  const { clientId: roomId } = room;

  const shownRoom =
    preview?.room === room ? { ...room, elements: preview.elements } : room;
  const layout = useRoomLayout(shownRoom);
  const elements = catalog ? baseElements(shownRoom, catalog) : [];

  if (
    catalog &&
    selectedId !== null &&
    !elements.some((element) => element.clientId === selectedId)
  ) {
    setSelectedId(null);
  }

  const sizes =
    catalog && selectedId !== null
      ? openingSizes(shownRoom, selectedId, catalog)
      : null;

  const latestRoom = useCallback(
    () =>
      useDraft
        .getState()
        .rooms.find((candidate) => candidate.clientId === roomId),
    [roomId],
  );

  const show = useCallback((next: Preview | null) => {
    previewRef.current = next;
    setPreview(next);
  }, []);

  const move = useCallback(
    (clientId: string, target: OpeningTarget) => {
      const latest = latestRoom();
      if (!catalog || !latest) return;
      const result = moveOpening(latest, clientId, target, catalog);
      if (result.ok) show({ room: latest, elements: result.elements });
    },
    [catalog, latestRoom, show],
  );

  const moveEnd = useCallback(
    (clientId: string) => {
      const pending = previewRef.current;
      show(null);
      const latest = latestRoom();
      if (!catalog || !latest || pending?.room !== latest) return;
      const at = (candidate: DraftRoom) =>
        roomLayout(candidate, catalog)?.openings.find(
          (opening) => opening.clientId === clientId,
        );
      const from = at(latest);
      const to = at({ ...latest, elements: pending.elements });
      if (from?.wall === to?.wall && from?.offsetMm === to?.offsetMm) return;
      setRoomElements(roomId, pending.elements);
    },
    [catalog, latestRoom, roomId, setRoomElements, show],
  );

  const moveCancel = useCallback(() => show(null), [show]);

  const placeOnWall = useCallback(
    (clientId: string, wall: Wall, offsetMm: number): boolean => {
      const latest = latestRoom();
      if (!catalog || !latest) return false;
      const result = moveOpening(latest, clientId, { wall, offsetMm }, catalog);
      if (result.ok) setRoomElements(roomId, result.elements);
      return result.ok;
    },
    [catalog, latestRoom, roomId, setRoomElements],
  );

  const placeAt = useCallback(
    (clientId: string, target: OpeningTarget): DistanceResult => {
      const latest = latestRoom();
      if (!catalog || !latest) return { ok: false, nearestMm: null };
      const exact = (offsetMm: number) =>
        moveOpening(latest, clientId, { ...target, offsetMm }, catalog, {
          exact: true,
        });
      const result = exact(target.offsetMm);
      if (result.ok) {
        setRoomElements(roomId, result.elements);
        return { ok: true };
      }
      const near = moveOpening(latest, clientId, target, catalog);
      const spot = near.ok
        ? near.elements.find((element) => element.clientId === clientId)
            ?.placement
        : undefined;
      if (!spot) return { ok: false, nearestMm: null };
      const whole = [Math.floor, Math.ceil]
        .map((round) => round(spot.offsetMm / CM_MM) * CM_MM)
        .find((offsetMm) => exact(offsetMm).ok);
      return { ok: false, nearestMm: whole ?? spot.offsetMm };
    },
    [catalog, latestRoom, roomId, setRoomElements],
  );

  const write = useCallback(
    (result: SizeResult) => {
      if (result.ok) setRoomElements(roomId, result.elements);
      return result;
    },
    [roomId, setRoomElements],
  );

  const resize = useCallback(
    (
      clientId: string,
      size: { widthMm: number } | { heightMm: number },
    ): SizeResult => {
      const latest = latestRoom();
      if (!catalog || !latest) return { ok: false, reason: 'NO_SIZE' };
      return write(resizeOpening(latest, clientId, size, catalog));
    },
    [catalog, latestRoom, write],
  );

  const lift = useCallback(
    (clientId: string, bottomMm: number): SizeResult => {
      const latest = latestRoom();
      if (!catalog || !latest) return { ok: false, reason: 'NO_SIZE' };
      return write(setBottom(latest, clientId, bottomMm, catalog));
    },
    [catalog, latestRoom, write],
  );

  return {
    catalog,
    isError,
    refetch,
    layout,
    elements,
    selectedId,
    select: setSelectedId,
    move,
    moveEnd,
    moveCancel,
    placeOnWall,
    placeAt,
    sizes,
    resize,
    lift,
  };
}
