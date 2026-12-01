'use client';

import type { RuleLevel } from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback } from 'react';
import { Button, Checkbox, IconButton, Select } from '@/components/ui';
import { useEnumLabel } from '@/features/admin/pricing/formula';
import {
  allowedMeasures,
  type CompositeTemplate,
  FINISH_LEVELS,
  type FinishLevel,
  type Term,
} from '@/features/admin/pricing/templates';
import type { AdminCoefficient } from '@/lib/admin-api/coefficients';
import styles from './Builder.module.css';
import { CoefficientPicker } from './CoefficientPicker';
import { levelFlags } from './level-flags';
import { positioned } from './positioned';

export type CompositeBuilderProps = {
  level: RuleLevel;
  template: CompositeTemplate;
  coefficients: readonly AdminCoefficient[];
  onChange: (template: CompositeTemplate) => void;
};

type TermCardProps = {
  level: RuleLevel;
  index: number;
  term: Term;
  coefficients: readonly AdminCoefficient[];
  onChange: (index: number, term: Term) => void;
  onRemove: (index: number) => void;
};

function TermCard({
  level,
  index,
  term,
  coefficients,
  onChange,
  onRemove,
}: TermCardProps) {
  const t = useTranslations('AdminRules.builder.composite');
  const tVars = useTranslations('AdminFormula.vars');
  const locale = useLocale() as 'en' | 'uk';
  const levelLabel = useEnumLabel();
  const number = index + 1;
  const flags = levelFlags(level);
  const measures = allowedMeasures(level);
  const nameOf = (key: string) =>
    coefficients.find((coefficient) => coefficient.key === key)?.name[locale] ??
    key;

  const handleMeasure = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(index, { ...term, measure: event.target.value }),
    [index, term, onChange],
  );
  const handleAddCoefficient = useCallback(
    (key: string) =>
      key !== '' &&
      onChange(index, { ...term, coefficients: [...term.coefficients, key] }),
    [index, term, onChange],
  );
  const handleRemoveCoefficient = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const { key } = event.currentTarget.dataset;
      onChange(index, {
        ...term,
        coefficients: term.coefficients.filter((item) => item !== key),
      });
    },
    [index, term, onChange],
  );
  const handleFactor = useCallback(
    (key: string) => onChange(index, { ...term, factor: key || null }),
    [index, term, onChange],
  );
  const handleFinish = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const { value, checked } = event.target;
      onChange(index, {
        ...term,
        finishLevels: FINISH_LEVELS.filter((item) =>
          item === value ? checked : term.finishLevels.includes(item),
        ),
      });
    },
    [index, term, onChange],
  );
  const handleFlag = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(index, { ...term, flag: event.target.value || null }),
    [index, term, onChange],
  );
  const handleRemove = useCallback(() => onRemove(index), [index, onRemove]);

  return (
    <fieldset className={styles.card}>
      <legend className={styles.legend}>{t('term', { n: number })}</legend>
      <Select
        label={t('measure')}
        hint={tVars(`${term.measure}.hint` as never)}
        value={term.measure}
        onChange={handleMeasure}
      >
        {measures.map((measure) => (
          <option key={measure} value={measure}>
            {tVars(`${measure}.label` as never)}
          </option>
        ))}
      </Select>
      <div className={styles.group} role="group" aria-label={t('coefficients')}>
        <p className={styles.fixed}>{t('coefficients')}</p>
        {term.coefficients.length === 0 ? (
          <p className={styles.note}>{t('noCoefficients')}</p>
        ) : (
          <ul className={styles.chips}>
            {term.coefficients.map((key) => (
              <li key={key} className={styles.chip}>
                <span>{nameOf(key)}</span>
                <IconButton
                  icon="close"
                  label={t('removeCoefficient', { name: nameOf(key) })}
                  data-key={key}
                  onClick={handleRemoveCoefficient}
                />
              </li>
            ))}
          </ul>
        )}
        <CoefficientPicker
          label={t('addCoefficient')}
          hint={t('coefficientsHint')}
          value=""
          coefficients={coefficients}
          exclude={term.coefficients}
          onChange={handleAddCoefficient}
        />
      </div>
      <CoefficientPicker
        label={t('factor')}
        hint={t('factorHint')}
        value={term.factor ?? ''}
        emptyLabel={t('noFactor')}
        coefficients={coefficients}
        onChange={handleFactor}
      />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('finishLevels')}</legend>
        {FINISH_LEVELS.map((item: FinishLevel) => (
          <Checkbox
            key={item}
            label={levelLabel(item)}
            value={item}
            checked={term.finishLevels.includes(item)}
            onChange={handleFinish}
          />
        ))}
      </fieldset>
      <Select label={t('flag')} value={term.flag ?? ''} onChange={handleFlag}>
        <option value="">{t('always')}</option>
        {flags.map((flag) => (
          <option key={flag} value={flag}>
            {tVars(`${flag}.label` as never)}
          </option>
        ))}
      </Select>
      <div className={styles.actions}>
        <IconButton
          icon="trash"
          label={t('removeTerm', { n: number })}
          onClick={handleRemove}
        />
      </div>
    </fieldset>
  );
}

export function CompositeBuilder({
  level,
  template,
  coefficients,
  onChange,
}: CompositeBuilderProps) {
  const t = useTranslations('AdminRules.builder.composite');

  const handleTerm = useCallback(
    (index: number, term: Term) =>
      onChange({
        ...template,
        terms: template.terms.map((item, at) => (at === index ? term : item)),
      }),
    [template, onChange],
  );
  const handleRemove = useCallback(
    (index: number) =>
      onChange({
        ...template,
        terms: template.terms.filter((_, at) => at !== index),
      }),
    [template, onChange],
  );
  const handleAdd = useCallback(() => {
    const [first] = allowedMeasures(level);
    onChange({
      ...template,
      terms: [
        ...template.terms,
        {
          measure: template.terms.at(-1)?.measure ?? first,
          coefficients: [],
          factor: null,
          finishLevels: [...FINISH_LEVELS],
          flag: null,
        },
      ],
    });
  }, [level, template, onChange]);

  return (
    <div className={styles.root}>
      <p className={styles.note}>{t('intro')}</p>
      {template.terms.length === 0 ? (
        <p className={styles.note}>{t('empty')}</p>
      ) : null}
      {positioned(template.terms).map(({ item: term, position: index }) => (
        <TermCard
          key={index}
          level={level}
          index={index}
          term={term}
          coefficients={coefficients}
          onChange={handleTerm}
          onRemove={handleRemove}
        />
      ))}
      <div className={styles.actions}>
        <Button onClick={handleAdd}>{t('addTerm')}</Button>
      </div>
    </div>
  );
}
