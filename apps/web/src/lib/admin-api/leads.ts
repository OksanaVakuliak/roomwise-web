import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { components } from '@/generated/api';
import { useUserActive } from '@/lib/activity';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { acknowledged } from './acknowledged';
import { toAdminError } from './errors';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminLead = Schemas['LeadAdminDto_Output'];
export type AdminLeadsPage = Schemas['LeadListResponseDto_Output'];
export type AdminLeadRow = AdminLeadsPage['items'][number];
export type AdminLeadNote = Schemas['LeadNoteDto_Output'];
export type LeadStatus = AdminLead['status'];
export type LeadStatusBody = Schemas['ChangeLeadStatusDto'];
export type LeadNoteBody = Schemas['AddLeadNoteDto'];
export type LeadLang = 'en' | 'uk';

export type LeadListParams = {
  q?: string;
  status?: LeadStatus;
  page?: number;
  pageSize?: number;
};

const leadsArea = () => adminKeys.area('leads');

const definedParams = (params: LeadListParams): LeadListParams =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== '',
    ),
  );

export const NEW_LEADS_REFETCH_MS = 60_000;
export const NEW_LEADS_IDLE_MS = 10 * 60_000;

export async function fetchNewLeadsCount(): Promise<number> {
  const page = await unwrap(
    api.GET('/api/v1/admin/leads', {
      params: { query: { status: 'NEW', pageSize: 1 } },
    }),
  );
  return page.total;
}

export function useNewLeadsCount() {
  const ready = useCatalogReady();
  const active = useUserActive(NEW_LEADS_IDLE_MS);
  const query = useQuery({
    queryKey: adminKeys.area('leads', 'new-count'),
    queryFn: fetchNewLeadsCount,
    enabled: ready,
    refetchInterval: active ? NEW_LEADS_REFETCH_MS : false,
  });
  const { refetch, dataUpdatedAt } = query;

  useEffect(() => {
    if (
      active &&
      dataUpdatedAt > 0 &&
      Date.now() - dataUpdatedAt >= NEW_LEADS_REFETCH_MS
    ) {
      void refetch();
    }
  }, [active, dataUpdatedAt, refetch]);

  return query;
}

export function fetchLeads(
  params: LeadListParams = {},
): Promise<AdminLeadsPage> {
  return unwrap(
    api.GET('/api/v1/admin/leads', {
      params: { query: definedParams(params) },
    }),
  );
}

export function fetchLead(id: string, lang: LeadLang): Promise<AdminLead> {
  return unwrap(
    api.GET('/api/v1/admin/leads/{id}', {
      params: { path: { id }, query: { lang } },
    }),
  );
}

export function changeLeadStatus(
  gate: WriteGate,
  id: string,
  body: LeadStatusBody,
  lang: LeadLang,
): Promise<AdminLead> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/leads/{id}/status', {
        params: { path: { id }, query: { lang } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function addLeadNote(
  gate: WriteGate,
  id: string,
  body: LeadNoteBody,
): Promise<AdminLeadNote> {
  return gate.write(
    () =>
      api.POST('/api/v1/admin/leads/{id}/notes', {
        params: { path: { id } },
        body,
      }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export async function deleteLead(gate: WriteGate, id: string): Promise<void> {
  await gate.write(
    async () =>
      acknowledged(
        await api.DELETE('/api/v1/admin/leads/{id}', {
          params: { path: { id } },
        }),
      ),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useLeads(params: LeadListParams = {}) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('leads', 'list', params),
    queryFn: () => fetchLeads(params),
    enabled: ready,
    placeholderData: (previous) => previous,
  });
}

export function useLead(id: string | undefined, lang: LeadLang) {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: adminKeys.area('leads', 'item', id, lang),
    queryFn: () => fetchLead(id as string, lang),
    enabled: ready && id !== undefined,
  });
}

function useLeadMutation<Variables extends { id: string }, Result>(
  write: (gate: WriteGate, variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leadsArea() }),
    onError: (error, { id }) => {
      if (toAdminError(error).kind !== 'stale') return;
      void queryClient.invalidateQueries({
        queryKey: adminKeys.area('leads', 'item', id),
      });
    },
  });
}

export function useChangeLeadStatus() {
  return useLeadMutation(
    (
      gate,
      { id, body, lang }: { id: string; body: LeadStatusBody; lang: LeadLang },
    ) => changeLeadStatus(gate, id, body, lang),
  );
}

export function useAddLeadNote() {
  return useLeadMutation(
    (gate, { id, body }: { id: string; body: LeadNoteBody }) =>
      addLeadNote(gate, id, body),
  );
}

export function useDeleteLead() {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (id: string) => deleteLead(gate, id),
    onSuccess: async (_result, id) => {
      queryClient.removeQueries({
        queryKey: adminKeys.area('leads', 'item', id),
      });
      queryClient.setQueriesData<AdminLeadsPage>(
        { queryKey: adminKeys.area('leads', 'list') },
        (page) =>
          page?.items.some((item) => item.id === id)
            ? {
                ...page,
                items: page.items.filter((item) => item.id !== id),
                total: page.total - 1,
              }
            : page,
      );
      await queryClient.invalidateQueries({
        queryKey: leadsArea(),
        predicate: (query) => query.queryKey[2] !== 'item',
      });
    },
  });
}
