import {
  ELEMENT_KINDS,
  type ElementCatalog,
  type ElementKind,
  OPENING_KINDS,
  type OpeningKind,
} from '@roomwise/calc-engine';
import { useCallback, useState } from 'react';
import { useElementCatalog } from '@/lib/api/elements';
import type { DraftRoom } from '@/lib/draft/schema';
import {
  addElement,
  type EditRefusal,
  type EditResult,
  elementsOfKind,
  type FinishKind,
  setOpeningCount,
  toggleFinish as toggleRoomFinish,
} from '@/lib/elements/edit';
import { useDraft } from '@/stores/draft';

export type RoomElementRefusal = { kind: ElementKind; reason: EditRefusal };

type Refused = RoomElementRefusal & { room: DraftRoom };

const ROOM_KEYS = [
  'clientId',
  'roomTypeCode',
  'lengthM',
  'widthM',
  'heightM',
  'elements',
] as const;

function isOpeningKind(kind: ElementKind): kind is OpeningKind {
  return (OPENING_KINDS as readonly ElementKind[]).includes(kind);
}

function catalogKinds(catalog: ElementCatalog | undefined): ElementKind[] {
  return ELEMENT_KINDS.filter((kind) =>
    catalog?.types.some((type) => type.kind === kind),
  );
}

export function useRoomElements(room: DraftRoom) {
  const { data: catalog, isError, refetch } = useElementCatalog();
  const setRoomElements = useDraft((state) => state.setRoomElements);
  const resetRoomElements = useDraft((state) => state.resetRoomElements);
  const [refused, setRefused] = useState<Refused | null>(null);
  const stale =
    refused !== null &&
    ROOM_KEYS.some((key) => refused.room[key] !== room[key]);
  if (stale) setRefused(null);

  const { clientId } = room;
  const apply = useCallback(
    (
      kind: ElementKind,
      edit: (latest: DraftRoom, catalog: ElementCatalog) => EditResult,
    ) => {
      const latest = useDraft
        .getState()
        .rooms.find((candidate) => candidate.clientId === clientId);
      if (!catalog || !latest) return;
      const result = edit(latest, catalog);
      if (result.ok) {
        setRefused(null);
        setRoomElements(clientId, result.elements);
      } else {
        setRefused({ kind, reason: result.reason, room: latest });
      }
    },
    [catalog, clientId, setRoomElements],
  );

  const setCount = useCallback(
    (kind: OpeningKind, count: number) =>
      apply(kind, (latest, loaded) =>
        setOpeningCount(latest, kind, count, loaded),
      ),
    [apply],
  );
  const add = useCallback(
    (kind: ElementKind) =>
      apply(kind, (latest, loaded) => addElement(latest, kind, loaded)),
    [apply],
  );
  const toggleFinish = useCallback(
    (kind: FinishKind, on: boolean) =>
      apply(kind, (latest, loaded) =>
        toggleRoomFinish(latest, kind, on, loaded),
      ),
    [apply],
  );
  const reset = useCallback(() => {
    setRefused(null);
    resetRoomElements(clientId);
  }, [clientId, resetRoomElements]);

  const kinds = catalogKinds(catalog);
  const countOf = (kind: ElementKind) =>
    catalog ? elementsOfKind(room, kind, catalog).length : 0;

  return {
    catalog,
    isError,
    refetch,
    openings: kinds
      .filter(isOpeningKind)
      .map((kind) => ({ kind, count: countOf(kind) })),
    finishes: kinds
      .filter((kind): kind is FinishKind => !isOpeningKind(kind))
      .map((kind) => ({ kind, on: countOf(kind) > 0 })),
    setCount,
    add,
    toggleFinish,
    reset,
    refusal:
      refused && !stale ? { kind: refused.kind, reason: refused.reason } : null,
  };
}
