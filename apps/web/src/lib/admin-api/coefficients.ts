import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components, paths } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminCoefficient = Schemas['CoefficientAdminDto_Output'];
export type AdminCoefficientsResponse =
  Schemas['CoefficientListResponseDto_Output'];
export type CoefficientGroup = NonNullable<
  NonNullable<
    paths['/api/v1/admin/pricing/coefficients']['get']['parameters']['query']
  >['group']
>;
export type CreateCoefficientBody = Schemas['CoefficientInputDto'];
export type UpdateCoefficientBody = Schemas['UpdateCoefficientDto'];

const pricingArea = () => adminKeys.area('pricing');

export async function fetchCoefficients(
  group?: CoefficientGroup,
): Promise<AdminCoefficient[]> {
  const { items } = await unwrap(
    api.GET('/api/v1/admin/pricing/coefficients', {
      params: { query: group ? { group } : {} },
    }),
  );
  return items;
}

export function createCoefficient(
  gate: WriteGate,
  body: CreateCoefficientBody,
): Promise<AdminCoefficient> {
  return gate.write(
    () => api.POST('/api/v1/admin/pricing/coefficients', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function updateCoefficient(
  gate: WriteGate,
  id: string,
  body: UpdateCoefficientBody,
): Promise<AdminCoefficient> {
  return gate.write(
    () =>
      api.PATCH('/api/v1/admin/pricing/coefficients/{id}', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteCoefficient(
  gate: WriteGate,
  id: string,
): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/pricing/coefficients/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useCoefficients(group?: CoefficientGroup) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('pricing', 'coefficients', group ?? 'all'),
    queryFn: () => fetchCoefficients(group),
    enabled: ready,
  });
}

export function useCoefficient(id: string | undefined) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('pricing', 'coefficients', 'all'),
    queryFn: () => fetchCoefficients(),
    enabled: ready && id !== undefined,
    select: (items) => items.find((item) => item.id === id) ?? null,
  });
}

function useCoefficientMutation<Variables, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: pricingArea() }),
  });
}

export function useCreateCoefficient() {
  return useCoefficientMutation((gate, body: CreateCoefficientBody) =>
    createCoefficient(gate, body),
  );
}

export function useUpdateCoefficient() {
  return useCoefficientMutation(
    (gate, { id, body }: { id: string; body: UpdateCoefficientBody }) =>
      updateCoefficient(gate, id, body),
  );
}

export function useDeleteCoefficient() {
  return useCoefficientMutation((gate, id: string) =>
    deleteCoefficient(gate, id),
  );
}
