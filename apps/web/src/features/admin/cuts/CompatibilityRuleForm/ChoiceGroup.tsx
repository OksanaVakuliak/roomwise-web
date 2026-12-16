'use client';

import { useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useMemo } from 'react';
import { Checkbox } from '@/components/ui';
import styles from './CompatibilityRuleForm.module.css';

export type Choice = { value: string; label: string; hint?: string };

type ChoiceGroupProps = {
  legend: string;
  hint?: string;
  choices: Choice[];
  selected: string[];
  loading?: boolean;
  onChange: (next: string[]) => void;
};

export function ChoiceGroup({
  legend,
  hint,
  choices,
  selected,
  loading,
  onChange,
}: ChoiceGroupProps) {
  const t = useTranslations('AdminCuts.compatibility.form');

  const shown = useMemo<Choice[]>(() => {
    const known = new Set(choices.map((choice) => choice.value));
    const extra = loading
      ? []
      : selected
          .filter((value) => !known.has(value))
          .map((value) => ({
            value,
            label: t('missingChoice', { value }),
          }));
    return [...choices, ...extra];
  }, [choices, selected, loading, t]);

  const onToggle = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value, checked } = event.target;
      const next = new Set(selected);
      if (checked) next.add(value);
      else next.delete(value);
      onChange(
        shown.map((choice) => choice.value).filter((item) => next.has(item)),
      );
    },
    [selected, shown, onChange],
  );

  return (
    <fieldset className={styles.choices}>
      <legend className={styles.legend}>{legend}</legend>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      {shown.length > 0 ? (
        <div className={styles.choiceList}>
          {shown.map((choice) => (
            <Checkbox
              key={choice.value}
              label={choice.label}
              hint={choice.hint}
              value={choice.value}
              checked={selected.includes(choice.value)}
              onChange={onToggle}
            />
          ))}
        </div>
      ) : (
        <p className={styles.hint}>
          {loading ? t('loadingOptions') : t('noChoices')}
        </p>
      )}
    </fieldset>
  );
}
