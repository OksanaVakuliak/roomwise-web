import type { PricingData, RoomTypeCode } from '@roomwise/calc-engine';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import {
  DRAFT_VERSION,
  type DraftMigration,
  migrate as migrateDraft,
} from '@/lib/draft/migrate';
import {
  type ReconcileCatalog,
  type Replacement,
  reconcile,
} from '@/lib/draft/reconcile';
import {
  roomQuantitiesOf,
  withRoomQuantities,
} from '@/lib/draft/room-quantities';
import {
  addRoom as addDraftRoom,
  createRoom,
  type OptionMinimum,
  removeRoom as removeDraftRoom,
  renameRoom as renameDraftRoom,
  withoutRoom,
  withRoomClientIds,
} from '@/lib/draft/rooms';
import {
  createDefaultDraft,
  type DraftElement,
  type DraftRoom,
  type DraftV1,
  DraftV1Schema,
  type StepId,
} from '@/lib/draft/schema';
import {
  disableCategory as disableDraftCategory,
  selectProduct as selectDraftProduct,
} from '@/lib/draft/selections';
import {
  addCovering as addDraftCovering,
  removeCovering as removeDraftCovering,
  setAreaShare as setDraftAreaShare,
} from '@/lib/draft/shares';
import { stepIndex } from '@/lib/draft/steps';
import {
  applyStyle,
  type DefaultMaterials,
  materialsForRoom,
  type RoomCatalog,
  type RoomTypesCatalog,
  retypeSelections,
} from '@/lib/draft/style';
import { normalizeDraft, type SurfaceCategory } from '@/lib/draft/surfaces';
import {
  findHeatedFloorOption,
  isHeatedFloorAllowed,
} from '@/lib/engine/heated-floor';
import { isOptionAllowedForRoom } from '@/lib/engine/room-options';
import { createSafeStorage } from './safe-storage';

function dropDisallowedRoomOptions(
  options: DraftV1['options'],
  clientId: string,
  roomTypeCode: RoomTypeCode | null,
  rooms: readonly DraftRoom[],
  pricingOptions: readonly PricingData['options'][number][],
): DraftV1['options'] {
  const result: DraftV1['options'] = {};
  for (const [id, chosen] of Object.entries(options)) {
    const option = pricingOptions.find((item) => item.id === id);
    const stale =
      option !== undefined &&
      (roomTypeCode === null || !isOptionAllowedForRoom(option, roomTypeCode));
    const next = stale
      ? withoutRoom(chosen, clientId, rooms, option.minQuantity)
      : chosen;
    if (next) {
      result[id] = next;
    }
  }
  return result;
}

export const DRAFT_STORAGE_KEY = 'roomwise-draft';

export type DraftNotice = NonNullable<DraftMigration['notice']>;

type DraftState = DraftV1 & {
  revision: number;
  storageAvailable: boolean;
  notice: DraftNotice | null;
  heatedFloorReset: boolean;
  replacements: Replacement[];
  setStep: (step: StepId) => void;
  setObject: (patch: Partial<DraftV1['object']>) => void;
  setScope: (scope: DraftV1['object']['scope']) => void;
  selectStyle: (
    defaultMaterials: DefaultMaterials,
    roomTypes: RoomTypesCatalog,
    auto?: boolean,
  ) => void;
  clearStyle: () => void;
  addRoom: (catalog?: RoomCatalog) => string | null;
  updateRoom: (
    clientId: string,
    patch: Partial<
      Pick<DraftRoom, 'roomTypeCode' | 'lengthM' | 'widthM' | 'heightM'>
    >,
    catalog?: RoomCatalog,
    pricingOptions?: readonly PricingData['options'][number][],
  ) => void;
  setHeatedFloor: (clientId: string, on: boolean) => void;
  setRoomElements: (clientId: string, elements: DraftElement[]) => void;
  resetRoomElements: (clientId: string) => void;
  toggleRoomOption: (optionId: string, clientId: string) => void;
  setRoomOptionQuantity: (
    optionId: string,
    clientId: string,
    quantity: number,
    roomIds: readonly string[],
    minQuantity?: number,
  ) => void;
  toggleOption: (optionId: string, on: boolean, quantity?: number) => void;
  setOptionQuantity: (optionId: string, quantity: number) => void;
  renameRoom: (clientId: string, name: string) => void;
  removeRoom: (clientId: string, minimums?: readonly OptionMinimum[]) => void;
  selectProduct: (
    roomClientId: string,
    categoryId: string,
    productId: string,
    siblingIds?: readonly string[],
  ) => void;
  disableCategory: (
    roomClientId: string,
    categoryId: string,
    categories: readonly SurfaceCategory[],
  ) => void;
  addCovering: (
    roomClientId: string,
    categoryId: string,
    categories: readonly SurfaceCategory[],
  ) => void;
  setAreaShare: (
    roomClientId: string,
    categoryId: string,
    percent: number,
  ) => void;
  removeCovering: (
    roomClientId: string,
    categoryId: string,
    categories: readonly SurfaceCategory[],
  ) => void;
  normalizeSurfaces: (roomTypes: RoomTypesCatalog) => void;
  reconcileCatalog: (catalog: ReconcileCatalog) => void;
  dismissReplacements: () => void;
  setLastSaved: (lastSaved: DraftV1['lastSaved']) => void;
  replaceDraft: (draft: DraftV1) => void;
  reset: () => void;
  dismissNotice: () => void;
  dismissHeatedFloorReset: () => void;
};

let pendingNotice: DraftNotice | null = null;

const DRAFT_KEYS = Object.keys(DraftV1Schema.shape) as (keyof DraftV1)[];

export function pickDraft(state: DraftV1): DraftV1 {
  return Object.fromEntries(
    DRAFT_KEYS.map((key) => [key, state[key]]),
  ) as DraftV1;
}

function mergeReplacements(
  current: Replacement[],
  added: Replacement[],
): Replacement[] {
  const keyOf = (item: Replacement) =>
    `${item.roomClientId}:${item.categoryId}`;
  const addedKeys = new Set(added.map(keyOf));
  return [...current.filter((item) => !addedKeys.has(keyOf(item))), ...added];
}

function markStorageCorrupt() {
  pendingNotice = 'draftReset';
}

function markStorageUnavailable() {
  if (useDraft.getState().storageAvailable) {
    useDraft.setState({ storageAvailable: false });
  }
}

export const useDraft = create<DraftState>()(
  persist(
    (set, get) => ({
      ...createDefaultDraft(),
      revision: 0,
      storageAvailable: true,
      notice: null,
      heatedFloorReset: false,
      replacements: [],
      setStep: (step) =>
        set((state) => ({
          step,
          furthestStep:
            stepIndex(step) > stepIndex(state.furthestStep)
              ? step
              : state.furthestStep,
          revision: state.revision + 1,
        })),
      setObject: (patch) =>
        set((state) => ({
          object: { ...state.object, ...patch },
          revision: state.revision + 1,
        })),
      setScope: (scope) =>
        set((state) => ({
          object: { ...state.object, scope },
          ...(scope === 'PARTIAL' &&
            state.styleAuto === true && {
              styleId: null,
              styleAuto: undefined,
            }),
          revision: state.revision + 1,
        })),
      selectStyle: (defaultMaterials, roomTypes, auto = false) =>
        set((state) => ({
          ...applyStyle(pickDraft(state), defaultMaterials, roomTypes),
          styleAuto: auto,
          revision: state.revision + 1,
        })),
      clearStyle: () =>
        set((state) => ({
          styleId: null,
          styleAuto: false,
          revision: state.revision + 1,
        })),
      addRoom: (catalog) => {
        const draft = pickDraft(get());
        const created = createRoom(draft, undefined, catalog?.roomTypes);
        const room =
          catalog?.defaultMaterials && draft.styleId !== null
            ? {
                ...created,
                selections: materialsForRoom(
                  created.roomTypeCode,
                  catalog.defaultMaterials,
                  catalog.roomTypes,
                  draft.object.scope,
                ),
              }
            : created;
        const next = addDraftRoom(draft, room);
        if (next === draft) {
          return null;
        }
        set((state) => ({ ...next, revision: state.revision + 1 }));
        return room.clientId;
      },
      updateRoom: (clientId, patch, catalog, pricingOptions) =>
        set((state) => {
          const heatedFloorOption =
            pricingOptions && findHeatedFloorOption(pricingOptions);
          let heatedFloorReset = false;
          let options = state.options;
          const rooms = state.rooms.map((room) => {
            if (room.clientId !== clientId) {
              return room;
            }
            let next = { ...room, ...patch };
            if (
              room.heatedFloor &&
              heatedFloorOption !== undefined &&
              patch.roomTypeCode !== undefined &&
              (patch.roomTypeCode === null ||
                !isHeatedFloorAllowed(heatedFloorOption, patch.roomTypeCode))
            ) {
              next = { ...next, heatedFloor: false };
              heatedFloorReset = true;
            }
            if (
              pricingOptions &&
              patch.roomTypeCode !== undefined &&
              patch.roomTypeCode !== room.roomTypeCode
            ) {
              options = dropDisallowedRoomOptions(
                options,
                clientId,
                patch.roomTypeCode,
                state.rooms,
                pricingOptions,
              );
            }
            if (
              !catalog ||
              patch.roomTypeCode === undefined ||
              patch.roomTypeCode === room.roomTypeCode
            ) {
              return next;
            }
            return {
              ...next,
              selections: retypeSelections(
                room.selections,
                patch.roomTypeCode,
                state.styleId === null ? null : catalog.defaultMaterials,
                catalog.roomTypes,
                state.object.scope,
              ),
            };
          });
          return {
            rooms,
            options,
            heatedFloorReset: heatedFloorReset || state.heatedFloorReset,
            revision: state.revision + 1,
          };
        }),
      setHeatedFloor: (clientId, on) =>
        set((state) => ({
          rooms: state.rooms.map((room) =>
            room.clientId === clientId ? { ...room, heatedFloor: on } : room,
          ),
          heatedFloorReset: on ? false : state.heatedFloorReset,
          revision: state.revision + 1,
        })),
      setRoomElements: (clientId, elements) =>
        set((state) => ({
          rooms: state.rooms.map((room) =>
            room.clientId === clientId ? { ...room, elements } : room,
          ),
          revision: state.revision + 1,
        })),
      resetRoomElements: (clientId) =>
        set((state) => ({
          rooms: state.rooms.map((room) =>
            room.clientId === clientId ? { ...room, elements: null } : room,
          ),
          revision: state.revision + 1,
        })),
      toggleRoomOption: (optionId, clientId) =>
        set((state) => {
          const { [optionId]: current, ...others } = state.options;
          const chosen = { ...current };
          const ids = chosen.roomClientIds ?? [];
          const next = withRoomClientIds(
            chosen,
            ids.includes(clientId)
              ? ids.filter((id) => id !== clientId)
              : [...ids, clientId],
          );
          return {
            options: next ? { ...others, [optionId]: next } : others,
            revision: state.revision + 1,
          };
        }),
      setRoomOptionQuantity: (
        optionId,
        clientId,
        quantity,
        roomIds,
        minQuantity,
      ) =>
        set((state) => {
          const { [optionId]: current, ...others } = state.options;
          const next = withRoomQuantities(
            {
              ...roomQuantitiesOf(current, roomIds),
              [clientId]: quantity,
            },
            quantity === 0 ? minQuantity : undefined,
          );
          return {
            options: next ? { ...others, [optionId]: next } : others,
            revision: state.revision + 1,
          };
        }),
      toggleOption: (optionId, on, quantity) =>
        set((state) => {
          const { [optionId]: _removed, ...others } = state.options;
          return {
            options: on
              ? {
                  ...others,
                  [optionId]: quantity === undefined ? {} : { quantity },
                }
              : others,
            revision: state.revision + 1,
          };
        }),
      setOptionQuantity: (optionId, quantity) =>
        set((state) => ({
          options: {
            ...state.options,
            [optionId]: { ...state.options[optionId], quantity },
          },
          revision: state.revision + 1,
        })),
      renameRoom: (clientId, name) =>
        set((state) => ({
          ...renameDraftRoom(pickDraft(state), clientId, name),
          revision: state.revision + 1,
        })),
      removeRoom: (clientId, minimums) =>
        set((state) => ({
          ...removeDraftRoom(pickDraft(state), clientId, minimums),
          heatedFloorReset: false,
          revision: state.revision + 1,
        })),
      selectProduct: (roomClientId, categoryId, productId, siblingIds) =>
        set((state) => ({
          ...selectDraftProduct(
            pickDraft(state),
            roomClientId,
            categoryId,
            productId,
            siblingIds,
          ),
          revision: state.revision + 1,
        })),
      disableCategory: (roomClientId, categoryId, categories) =>
        set((state) => ({
          ...disableDraftCategory(
            pickDraft(state),
            roomClientId,
            categoryId,
            categories,
          ),
          revision: state.revision + 1,
        })),
      addCovering: (roomClientId, categoryId, categories) =>
        set((state) => ({
          ...addDraftCovering(
            pickDraft(state),
            roomClientId,
            categoryId,
            categories,
          ),
          revision: state.revision + 1,
        })),
      setAreaShare: (roomClientId, categoryId, percent) =>
        set((state) => ({
          ...setDraftAreaShare(
            pickDraft(state),
            roomClientId,
            categoryId,
            percent,
          ),
          revision: state.revision + 1,
        })),
      removeCovering: (roomClientId, categoryId, categories) =>
        set((state) => ({
          ...removeDraftCovering(
            pickDraft(state),
            roomClientId,
            categoryId,
            categories,
          ),
          revision: state.revision + 1,
        })),
      normalizeSurfaces: (roomTypes) => {
        const draft = pickDraft(get());
        const next = normalizeDraft(draft, roomTypes);
        if (next !== draft) {
          set((state) => ({ ...next, revision: state.revision + 1 }));
        }
      },
      reconcileCatalog: (catalog) => {
        const draft = pickDraft(get());
        const result = reconcile(draft, catalog);
        if (result.draft === draft) {
          return;
        }
        set((state) => ({
          ...result.draft,
          replacements: mergeReplacements(
            state.replacements,
            result.replacements,
          ),
          revision: state.revision + 1,
        }));
      },
      dismissReplacements: () => set({ replacements: [] }),
      setLastSaved: (lastSaved) => set({ lastSaved }),
      replaceDraft: (draft) =>
        set((state) => ({
          styleAuto: undefined,
          ...draft,
          notice: null,
          heatedFloorReset: false,
          replacements: [],
          revision: state.revision + 1,
        })),
      reset: () =>
        set((state) => ({
          styleAuto: undefined,
          ...createDefaultDraft(),
          notice: null,
          heatedFloorReset: false,
          replacements: [],
          revision: state.revision + 1,
        })),
      dismissNotice: () => set({ notice: null }),
      dismissHeatedFloorReset: () => set({ heatedFloorReset: false }),
    }),
    {
      name: DRAFT_STORAGE_KEY,
      storage: createJSONStorage(() =>
        createSafeStorage(markStorageUnavailable, markStorageCorrupt),
      ),
      version: DRAFT_VERSION,
      skipHydration: true,
      partialize: (state): DraftV1 => ({
        step: state.step,
        furthestStep: state.furthestStep,
        object: state.object,
        rooms: state.rooms,
        styleId: state.styleId,
        ...(state.styleAuto !== undefined && { styleAuto: state.styleAuto }),
        options: state.options,
        lastSaved: state.lastSaved,
      }),
      migrate: (persisted, fromVersion) => {
        const { draft, notice } = migrateDraft(persisted, fromVersion);
        pendingNotice = notice ?? null;
        return draft;
      },
      merge: (persisted, current) => {
        const notice = pendingNotice;
        pendingNotice = null;
        if (persisted == null) {
          return { ...current, notice };
        }
        const parsed = DraftV1Schema.safeParse(persisted);
        const result = parsed.success
          ? { draft: parsed.data, notice: notice ?? undefined }
          : migrateDraft(persisted, DRAFT_VERSION);
        return {
          ...current,
          ...result.draft,
          notice: result.notice ?? null,
          revision: current.revision + 1,
        };
      },
    },
  ),
);

export function useDraftValue(): DraftV1 {
  return useDraft(useShallow(pickDraft));
}
