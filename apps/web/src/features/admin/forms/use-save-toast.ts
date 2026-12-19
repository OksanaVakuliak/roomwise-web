'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { toast } from '@/lib/toast';

type SaveToast = {
  (options?: { affectsCost?: boolean }): void;
  partial: () => void;
};

export function useSaveToast(): SaveToast {
  const t = useTranslations('Admin.form');
  const partial = useCallback(() => toast.info(t('savedPartial')), [t]);
  const notify = useCallback(
    ({ affectsCost = false }: { affectsCost?: boolean } = {}) => {
      toast.success(affectsCost ? t('savedCost') : t('saved'));
    },
    [t],
  );
  return useMemo(() => Object.assign(notify, { partial }), [notify, partial]);
}
