import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminPackageItem = Schemas['EngineeringPackageItemAdminDto_Output'];
export type CreatePackageItemBody = Schemas['CreateEngineeringPackageItemDto'];
export type UpdatePackageItemBody = Schemas['PatchEngineeringPackageItemDto'];
export type PackageItemOrderBody = Schemas['EngineeringPackageItemOrderDto'];
export type PackageItemStatusBody =
  Schemas['UpdateEngineeringPackageItemStatusDto'];

const packageItemsArea = () => adminKeys.area('engineering');

export async function fetchPackageItems(): Promise<AdminPackageItem[]> {
  const { items } = await unwrap(
    api.GET('/api/v1/admin/engineering/package-items'),
  );
  return items;
}

export function createPackageItem(
  gate: WriteGate,
  body: CreatePackageItemBody,
): Promise<AdminPackageItem> {
  return gate.write(
    () => api.POST('/api/v1/admin/engineering/package-items', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updatePackageItem(
  gate: WriteGate,
  id: string,
  body: UpdatePackageItemBody,
): Promise<AdminPackageItem> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/engineering/package-items/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deletePackageItem(
  gate: WriteGate,
  id: string,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/engineering/package-items/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function reorderPackageItems(
  gate: WriteGate,
  body: PackageItemOrderBody,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.PUT('/api/v1/admin/engineering/package-items/order', {
          body,
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function changePackageItemStatus(
  gate: WriteGate,
  id: string,
  body: PackageItemStatusBody,
): Promise<AdminPackageItem> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/engineering/package-items/{id}/status', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function usePackageItems() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('engineering', 'list'),
    queryFn: fetchPackageItems,
    enabled: ready,
  });
}

function usePackageItemMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: packageItemsArea() }),
  });
}

export function useCreatePackageItem() {
  return usePackageItemMutation((gate, body: CreatePackageItemBody) =>
    createPackageItem(gate, body),
  );
}

export function useUpdatePackageItem() {
  return usePackageItemMutation(
    (gate, { id, body }: { id: string; body: UpdatePackageItemBody }) =>
      updatePackageItem(gate, id, body),
  );
}

export function useDeletePackageItem() {
  return usePackageItemMutation((gate, id: string) =>
    deletePackageItem(gate, id),
  );
}

export function useReorderPackageItems() {
  return usePackageItemMutation((gate, body: PackageItemOrderBody) =>
    reorderPackageItems(gate, body),
  );
}

export function useChangePackageItemStatus() {
  return usePackageItemMutation(
    (gate, { id, body }: { id: string; body: PackageItemStatusBody }) =>
      changePackageItemStatus(gate, id, body),
  );
}
