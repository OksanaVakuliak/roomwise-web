import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminSettings = Schemas['ProjectsSettingsAdminDto_Output'];
export type UpdateSettingsBody = Schemas['PatchProjectsSettingsDto'];

const settingsKey = () => adminKeys.area('settings', 'projects');

export function fetchSettings(): Promise<AdminSettings> {
  return unwrap(api.GET('/api/v1/admin/projects/settings'));
}

export function updateSettings(
  gate: WriteGate,
  body: UpdateSettingsBody,
): Promise<AdminSettings> {
  return gate.write(
    () => api.PATCH('/api/v1/admin/projects/settings', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useSettings() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: settingsKey(),
    queryFn: fetchSettings,
    enabled: ready,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (body: UpdateSettingsBody) => updateSettings(gate, body),
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKey(), settings);
      return queryClient.invalidateQueries({ queryKey: settingsKey() });
    },
  });
}
