import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminLayerTemplate = Schemas['LayerTemplateAdminDto_Output'];
export type CreateLayerTemplateBody = Schemas['CreateLayerTemplateDto'];
export type UpdateLayerTemplateBody = Schemas['PatchLayerTemplateDto'];
export type LayerTemplateStatusBody = Schemas['UpdateLayerTemplateStatusDto'];
export type LayerTemplateSurface = AdminLayerTemplate['surface'];

export type AdminCompatibilityRule =
  Schemas['CompatibilityRuleAdminDto_Output'];
export type CreateCompatibilityRuleBody = Schemas['CreateCompatibilityRuleDto'];
export type UpdateCompatibilityRuleBody = Schemas['PatchCompatibilityRuleDto'];
export type CompatibilityRuleOrderBody = Schemas['CompatibilityRuleOrderDto'];

const cutsArea = () => adminKeys.area('cuts');

export async function fetchLayerTemplates(
  surface?: LayerTemplateSurface,
): Promise<AdminLayerTemplate[]> {
  const { items } = await unwrap(
    api.GET('/api/v1/admin/cuts/layer-templates', {
      params: { query: surface ? { surface } : {} },
    }),
  );
  return items;
}

export function fetchLayerTemplate(id: string): Promise<AdminLayerTemplate> {
  return unwrap(
    api.GET('/api/v1/admin/cuts/layer-templates/{id}', {
      params: { path: { id } },
    }),
  );
}

export function createLayerTemplate(
  gate: WriteGate,
  body: CreateLayerTemplateBody,
): Promise<AdminLayerTemplate> {
  return gate.write(
    () => api.POST('/api/v1/admin/cuts/layer-templates', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateLayerTemplate(
  gate: WriteGate,
  id: string,
  body: UpdateLayerTemplateBody,
): Promise<AdminLayerTemplate> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/cuts/layer-templates/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function changeLayerTemplateStatus(
  gate: WriteGate,
  id: string,
  body: LayerTemplateStatusBody,
): Promise<AdminLayerTemplate> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/cuts/layer-templates/{id}/status', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteLayerTemplate(
  gate: WriteGate,
  id: string,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/cuts/layer-templates/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function fetchCompatibilityRules(): Promise<
  AdminCompatibilityRule[]
> {
  const { items } = await unwrap(
    api.GET('/api/v1/admin/cuts/compatibility-rules'),
  );
  return items;
}

export function fetchCompatibilityRule(
  id: string,
): Promise<AdminCompatibilityRule> {
  return unwrap(
    api.GET('/api/v1/admin/cuts/compatibility-rules/{id}', {
      params: { path: { id } },
    }),
  );
}

export function createCompatibilityRule(
  gate: WriteGate,
  body: CreateCompatibilityRuleBody,
): Promise<AdminCompatibilityRule> {
  return gate.write(
    () => api.POST('/api/v1/admin/cuts/compatibility-rules', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateCompatibilityRule(
  gate: WriteGate,
  id: string,
  body: UpdateCompatibilityRuleBody,
): Promise<AdminCompatibilityRule> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/cuts/compatibility-rules/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteCompatibilityRule(
  gate: WriteGate,
  id: string,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/cuts/compatibility-rules/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function reorderCompatibilityRules(
  gate: WriteGate,
  body: CompatibilityRuleOrderBody,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.PUT('/api/v1/admin/cuts/compatibility-rules/order', {
          body,
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useLayerTemplates(surface?: LayerTemplateSurface) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('cuts', 'templates', 'list', surface ?? 'all'),
    queryFn: () => fetchLayerTemplates(surface),
    enabled: ready,
  });
}

export function useLayerTemplate(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('cuts', 'templates', 'item', id),
    queryFn: () => fetchLayerTemplate(id as string),
    enabled: ready && id !== undefined,
  });
}

export function useCompatibilityRules() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('cuts', 'rules', 'list'),
    queryFn: fetchCompatibilityRules,
    enabled: ready,
  });
}

export function useCompatibilityRule(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('cuts', 'rules', 'item', id),
    queryFn: () => fetchCompatibilityRule(id as string),
    enabled: ready && id !== undefined,
  });
}

function useCutsMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cutsArea() }),
  });
}

export function useCreateLayerTemplate() {
  return useCutsMutation((gate, body: CreateLayerTemplateBody) =>
    createLayerTemplate(gate, body),
  );
}

export function useUpdateLayerTemplate() {
  return useCutsMutation(
    (gate, { id, body }: { id: string; body: UpdateLayerTemplateBody }) =>
      updateLayerTemplate(gate, id, body),
  );
}

export function useChangeLayerTemplateStatus() {
  return useCutsMutation(
    (gate, { id, body }: { id: string; body: LayerTemplateStatusBody }) =>
      changeLayerTemplateStatus(gate, id, body),
  );
}

function useCutsDelete(
  kind: 'templates' | 'rules',
  remove: (gate: WriteGate, id: string) => Promise<void>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (id: string) => remove(gate, id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({
        queryKey: adminKeys.area('cuts', kind, 'item', id),
      });
      return queryClient.invalidateQueries({
        queryKey: cutsArea(),
        predicate: (query) => query.queryKey[4] !== id,
      });
    },
  });
}

export function useDeleteLayerTemplate() {
  return useCutsDelete('templates', deleteLayerTemplate);
}

export function useCreateCompatibilityRule() {
  return useCutsMutation((gate, body: CreateCompatibilityRuleBody) =>
    createCompatibilityRule(gate, body),
  );
}

export function useUpdateCompatibilityRule() {
  return useCutsMutation(
    (gate, { id, body }: { id: string; body: UpdateCompatibilityRuleBody }) =>
      updateCompatibilityRule(gate, id, body),
  );
}

export function useDeleteCompatibilityRule() {
  return useCutsDelete('rules', deleteCompatibilityRule);
}

export function useReorderCompatibilityRules() {
  return useCutsMutation((gate, body: CompatibilityRuleOrderBody) =>
    reorderCompatibilityRules(gate, body),
  );
}
