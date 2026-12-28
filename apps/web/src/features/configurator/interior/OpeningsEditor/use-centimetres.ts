import { useCallback, useMemo } from 'react';
import { useLang } from '@/lib/api/catalog';

export const CM_MM = 10;

export function useCentimetres() {
  const locale = useLang();
  const format = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: 1,
        useGrouping: false,
      }),
    [locale],
  );
  return useCallback((mm: number) => format.format(mm / CM_MM), [format]);
}
