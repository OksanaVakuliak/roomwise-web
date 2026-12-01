'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback } from 'react';
import { Link, Select } from '@/components/ui';
import { GROUPS } from '@/features/admin/pricing/coefficients/coefficient-values';
import type { AdminCoefficient } from '@/lib/admin-api/coefficients';
import styles from './CoefficientPicker.module.css';

export type CoefficientPickerProps = {
  label: string;
  value: string;
  coefficients: readonly AdminCoefficient[];
  onChange: (key: string) => void;
  emptyLabel?: string;
  exclude?: readonly string[];
  hint?: string;
  disabled?: boolean;
};

const NEW_COEFFICIENT_HREF = '/admin/pricing/coefficients/new';

export function CoefficientPicker({
  label,
  value,
  coefficients,
  onChange,
  emptyLabel,
  exclude = [],
  hint,
  disabled,
}: CoefficientPickerProps) {
  const t = useTranslations('AdminRules.builder.coefficient');
  const tGroups = useTranslations('AdminCoefficients.groups');
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value),
    [onChange],
  );

  const optionLabel = (coefficient: AdminCoefficient) =>
    t('option', {
      name: coefficient.name[locale],
      value: format.number(coefficient.value, { maximumFractionDigits: 4 }),
      unit: coefficient.unit[locale],
    });

  const available = coefficients.filter(
    (coefficient) =>
      coefficient.key === value || !exclude.includes(coefficient.key),
  );
  const known = coefficients.some((coefficient) => coefficient.key === value);

  return (
    <div className={styles.root}>
      <Select
        label={label}
        hint={hint}
        value={value}
        placeholder={emptyLabel === undefined ? t('placeholder') : undefined}
        disabled={disabled}
        onChange={handleChange}
      >
        {emptyLabel === undefined ? null : (
          <option value="">{emptyLabel}</option>
        )}
        {value !== '' && !known ? <option value={value}>{value}</option> : null}
        {GROUPS.map((group) => {
          const items = available
            .filter((coefficient) => coefficient.group === group)
            .sort((a, b) =>
              a.name[locale].localeCompare(b.name[locale], locale),
            );
          return items.length > 0 ? (
            <optgroup key={group} label={tGroups(group)}>
              {items.map((coefficient) => (
                <option key={coefficient.key} value={coefficient.key}>
                  {optionLabel(coefficient)}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </Select>
      <Link className={styles.link} href={NEW_COEFFICIENT_HREF}>
        {t('new')}
      </Link>
    </div>
  );
}
