import {
  type ElementCatalog,
  ElementCatalogSchema,
} from '@roomwise/calc-engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogKeys, useCatalogReady } from './catalog';
import { ApiRequestError } from './request-error';

export const ELEMENTS_PATH = '/api/v1/public/elements';

type CachedElements = { catalog: ElementCatalog; etag: string | null };

async function fetchElements(
  cached: CachedElements | undefined,
): Promise<CachedElements> {
  const etag = cached?.etag;
  const response = await fetch(ELEMENTS_PATH, {
    cache: 'no-store',
    headers: etag ? { 'If-None-Match': etag } : undefined,
  });
  if (response.status === 304 && cached) {
    return cached;
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined);
    throw new ApiRequestError(response.status, body);
  }
  const catalog = ElementCatalogSchema.parse(await response.json());
  return { catalog, etag: response.headers.get('ETag') };
}

const selectCatalog = (cached: CachedElements) => cached.catalog;

export function useElementCatalog() {
  const queryClient = useQueryClient();
  const ready = useCatalogReady();
  const queryKey = catalogKeys.elements();
  return useQuery({
    queryKey,
    queryFn: () =>
      fetchElements(queryClient.getQueryData<CachedElements>(queryKey)),
    select: selectCatalog,
    enabled: ready,
  });
}
