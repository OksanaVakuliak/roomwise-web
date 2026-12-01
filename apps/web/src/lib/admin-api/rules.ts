import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminRule = Schemas['RuleAdminDto_Output'];
export type AdminRulesResponse = Schemas['RuleListResponseDto_Output'];
export type CreateRuleBody = Schemas['RuleInputDto'];
export type UpdateRuleBody = Schemas['UpdateRuleDto'];
export type RuleOrderBody = Schemas['RuleOrderDto'];
export type ValidateFormulasBody = Schemas['ValidateFormulasDto'];
export type ValidateFormulasResult =
  Schemas['ValidateFormulasResponseDto_Output'];
export type PreviewRuleBody = Schemas['PreviewRuleDto'];
export type RulePreview = Schemas['RulePreviewDto_Output'];

const pricingArea = () => adminKeys.area('pricing');

export function fetchRules(): Promise<AdminRulesResponse> {
  return unwrap(api.GET('/api/v1/admin/pricing/rules'));
}

export function createRule(
  gate: WriteGate,
  body: CreateRuleBody,
): Promise<AdminRule> {
  return gate.write(
    () => api.POST('/api/v1/admin/pricing/rules', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateRule(
  gate: WriteGate,
  id: string,
  body: UpdateRuleBody,
): Promise<AdminRule> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/pricing/rules/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteRule(gate: WriteGate, id: string): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/pricing/rules/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function reorderRules(
  gate: WriteGate,
  body: RuleOrderBody,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.PUT('/api/v1/admin/pricing/rules/order', { body }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function validateFormulas(
  body: ValidateFormulasBody,
): Promise<ValidateFormulasResult> {
  return unwrap(api.POST('/api/v1/admin/pricing/formulas/validate', { body }));
}

export function previewRule(body: PreviewRuleBody): Promise<RulePreview> {
  return unwrap(api.POST('/api/v1/admin/pricing/rules/preview', { body }));
}

export function useRules() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('pricing', 'rules'),
    queryFn: fetchRules,
    enabled: ready,
  });
}

export function useRule(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('pricing', 'rules'),
    queryFn: fetchRules,
    enabled: ready && id !== undefined,
    select: ({ items }) => items.find((item) => item.id === id) ?? null,
  });
}

function useRuleMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: pricingArea() }),
  });
}

export function useCreateRule() {
  return useRuleMutation((gate, body: CreateRuleBody) =>
    createRule(gate, body),
  );
}

export function useUpdateRule() {
  return useRuleMutation(
    (gate, { id, body }: { id: string; body: UpdateRuleBody }) =>
      updateRule(gate, id, body),
  );
}

export function useDeleteRule() {
  return useRuleMutation((gate, id: string) => deleteRule(gate, id));
}

export function useReorderRules() {
  return useRuleMutation((gate, body: RuleOrderBody) =>
    reorderRules(gate, body),
  );
}

export function useValidateFormulas() {
  return useMutation({ mutationFn: validateFormulas });
}

export function usePreviewRule() {
  return useMutation({ mutationFn: previewRule });
}
