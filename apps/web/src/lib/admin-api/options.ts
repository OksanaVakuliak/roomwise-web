import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminOption = Schemas['OptionAdminDto_Output'];
export type OptionKind = AdminOption['kind'];
export type CreateOptionBody = Schemas['CreateOptionDto'];
export type UpdateOptionBody = Schemas['PatchOptionDto'];
export type OptionOrderBody = Schemas['OptionOrderDto'];
export type OptionStatusBody = Schemas['UpdateOptionStatusDto'];

const optionsArea = () => adminKeys.area('options');

export async function fetchOptions(kind: OptionKind): Promise<AdminOption[]> {
  const { items } = await unwrap(
    api.GET('/api/v1/admin/options', { params: { query: { kind } } }),
  );
  return items;
}

export function fetchOption(id: string): Promise<AdminOption> {
  return unwrap(
    api.GET('/api/v1/admin/options/{id}', { params: { path: { id } } }),
  );
}

export function createOption(
  gate: WriteGate,
  body: CreateOptionBody,
): Promise<AdminOption> {
  return gate.write(
    () => api.POST('/api/v1/admin/options', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateOption(
  gate: WriteGate,
  id: string,
  body: UpdateOptionBody,
): Promise<AdminOption> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/options/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteOption(gate: WriteGate, id: string): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/options/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function reorderOptions(
  gate: WriteGate,
  body: OptionOrderBody,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(await api.PUT('/api/v1/admin/options/order', { body })),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function changeOptionStatus(
  gate: WriteGate,
  id: string,
  body: OptionStatusBody,
): Promise<AdminOption> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/options/{id}/status', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useOptions(kind: OptionKind) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('options', 'list', kind),
    queryFn: () => fetchOptions(kind),
    enabled: ready,
  });
}

export function useOption(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('options', 'item', id),
    queryFn: () => fetchOption(id as string),
    enabled: ready && id !== undefined,
  });
}

function useOptionMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: optionsArea() }),
  });
}

export function useCreateOption() {
  return useOptionMutation((gate, body: CreateOptionBody) =>
    createOption(gate, body),
  );
}

export function useUpdateOption() {
  return useOptionMutation(
    (gate, { id, body }: { id: string; body: UpdateOptionBody }) =>
      updateOption(gate, id, body),
  );
}

export function useDeleteOption() {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (id: string) => deleteOption(gate, id),
    onSuccess: async (_result, id) => {
      queryClient.removeQueries({
        queryKey: adminKeys.area('options', 'item', id),
      });
      await queryClient.invalidateQueries({
        queryKey: optionsArea(),
        predicate: (query) => query.queryKey[3] !== id,
      });
    },
  });
}

export function useReorderOptions() {
  return useOptionMutation((gate, body: OptionOrderBody) =>
    reorderOptions(gate, body),
  );
}

export function useChangeOptionStatus() {
  return useOptionMutation(
    (gate, { id, body }: { id: string; body: OptionStatusBody }) =>
      changeOptionStatus(gate, id, body),
  );
}
