import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { components } from '@/generated/api';
import { unwrap, useCatalogReady } from '@/lib/api/catalog';
import { api } from '@/lib/api/client';
import { createWriteGate, type WriteGate } from '@/lib/api/write';
import { adminKeys } from './keys';

type Schemas = components['schemas'];

export type AdminExchangeRate = Schemas['ExchangeRateStatusDto_Output'];
export type ManualRateBody = Schemas['ManualRateInputDto'];

const exchangeRateKey = () => adminKeys.area('pricing', 'exchange-rate');

export function fetchExchangeRate(): Promise<AdminExchangeRate> {
  return unwrap(api.GET('/api/v1/admin/pricing/exchange-rate'));
}

export function setManualExchangeRate(
  gate: WriteGate,
  body: ManualRateBody,
): Promise<AdminExchangeRate> {
  return gate.write(
    () => api.PUT('/api/v1/admin/pricing/exchange-rate/manual', { body }),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function clearManualExchangeRate(
  gate: WriteGate,
): Promise<AdminExchangeRate> {
  return gate.write(
    () => api.DELETE('/api/v1/admin/pricing/exchange-rate/manual'),
    crypto.randomUUID(),
    { retry: 'unreached' },
  );
}

export function useExchangeRate() {
  const ready = useCatalogReady();
  return useQuery({
    queryKey: exchangeRateKey(),
    queryFn: fetchExchangeRate,
    enabled: ready,
  });
}

function useExchangeRateMutation<Variables>(
  write: (gate: WriteGate, variables: Variables) => Promise<AdminExchangeRate>,
) {
  const queryClient = useQueryClient();
  const [gate] = useState(createWriteGate);
  return useMutation({
    mutationFn: (variables: Variables) => write(gate, variables),
    onSuccess: (status) => {
      queryClient.setQueryData(exchangeRateKey(), status);
      return queryClient.invalidateQueries({ queryKey: exchangeRateKey() });
    },
  });
}

export function useSetManualExchangeRate() {
  return useExchangeRateMutation((gate, body: ManualRateBody) =>
    setManualExchangeRate(gate, body),
  );
}

export function useClearManualExchangeRate() {
  return useExchangeRateMutation((gate, _variables: void) =>
    clearManualExchangeRate(gate),
  );
}
