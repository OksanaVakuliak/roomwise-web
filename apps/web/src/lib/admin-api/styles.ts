import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminStyle = Schemas['StyleAdminDto_Output'];
export type AdminStyleRow =
  Schemas['StyleAdminListResponseDto_Output']['items'][number];
export type AdminStylePair = AdminStyle['pairs'][number];
export type CreateStyleBody = Schemas['CreateStyleDto'];
export type UpdateStyleBody = Schemas['PatchStyleDto'];
export type StyleOrderBody = Schemas['StyleOrderDto'];
export type StyleStatusBody = Schemas['UpdateStyleStatusDto'];
export type StyleDefaultMaterialsBody = Schemas['StyleDefaultMaterialsDto'];

const stylesArea = () => adminKeys.area('styles');

export async function fetchStyles(): Promise<AdminStyleRow[]> {
  const { items } = await unwrap(api.GET('/api/v1/admin/styles'));
  return items;
}

export function fetchStyle(id: string): Promise<AdminStyle> {
  return unwrap(
    api.GET('/api/v1/admin/styles/{id}', { params: { path: { id } } }),
  );
}

export function createStyle(
  gate: WriteGate,
  body: CreateStyleBody,
): Promise<AdminStyle> {
  return gate.write(
    () => api.POST('/api/v1/admin/styles', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateStyle(
  gate: WriteGate,
  id: string,
  body: UpdateStyleBody,
): Promise<AdminStyle> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/styles/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteStyle(gate: WriteGate, id: string): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/styles/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function reorderStyles(
  gate: WriteGate,
  body: StyleOrderBody,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(await api.PUT('/api/v1/admin/styles/order', { body })),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function changeStyleStatus(
  gate: WriteGate,
  id: string,
  body: StyleStatusBody,
): Promise<AdminStyle> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/styles/{id}/status', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function setStyleDefaultMaterials(
  gate: WriteGate,
  id: string,
  body: StyleDefaultMaterialsBody,
): Promise<AdminStyle> {
  return gate.write(
    () =>
      api.PUT('/api/v1/admin/styles/{id}/default-materials', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useStyles() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('styles', 'list'),
    queryFn: fetchStyles,
    enabled: ready,
  });
}

export function useStyle(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('styles', 'item', id),
    queryFn: () => fetchStyle(id as string),
    enabled: ready && id !== undefined,
  });
}

function useStyleMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: stylesArea() }),
  });
}

export function useCreateStyle() {
  return useStyleMutation((gate, body: CreateStyleBody) =>
    createStyle(gate, body),
  );
}

export function useUpdateStyle() {
  return useStyleMutation(
    (gate, { id, body }: { id: string; body: UpdateStyleBody }) =>
      updateStyle(gate, id, body),
  );
}

export function useDeleteStyle() {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (id: string) => deleteStyle(gate, id),
    onSuccess: async (_result, id) => {
      queryClient.removeQueries({
        queryKey: adminKeys.area('styles', 'item', id),
      });
      await queryClient.invalidateQueries({
        queryKey: stylesArea(),
        predicate: (query) => query.queryKey[3] !== id,
      });
    },
  });
}

export function useReorderStyles() {
  return useStyleMutation((gate, body: StyleOrderBody) =>
    reorderStyles(gate, body),
  );
}

export function useChangeStyleStatus() {
  return useStyleMutation(
    (gate, { id, body }: { id: string; body: StyleStatusBody }) =>
      changeStyleStatus(gate, id, body),
  );
}

export function useSetStyleDefaultMaterials() {
  return useStyleMutation(
    (gate, { id, body }: { id: string; body: StyleDefaultMaterialsBody }) =>
      setStyleDefaultMaterials(gate, id, body),
  );
}
