'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { CoefficientPicker } from '@/features/admin/pricing/builder/CoefficientPicker';
import type { AdminCoefficient } from '@/lib/admin-api/coefficients';

type CoefficientRowProps = {
  index: number;
  value: string;
  chosen: readonly string[];
  coefficients: readonly AdminCoefficient[];
  onChange: (index: number, key: string) => void;
};

export function CoefficientRow({
  index,
  value,
  chosen,
  coefficients,
  onChange,
}: CoefficientRowProps) {
  const t = useTranslations('AdminOptions');
  const handleChange = useCallback(
    (key: string) => onChange(index, key),
    [onChange, index],
  );
  const existing = value !== '';

  return (
    <CoefficientPicker
      label={
        existing ? t('coefficient', { number: index + 1 }) : t('addCoefficient')
      }
      value={value}
      coefficients={coefficients}
      exclude={chosen}
      emptyLabel={existing ? t('removeCoefficient') : undefined}
      onChange={handleChange}
    />
  );
}
