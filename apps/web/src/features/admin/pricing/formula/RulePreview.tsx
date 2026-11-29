'use client';

import { FORMULA_VARIABLES, type RuleLevel } from '@roomwise/calc-engine';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback, useId, useState } from 'react';
import {
  Banner,
  Button,
  Checkbox,
  KeyValueGrid,
  NumberField,
  SectionHeader,
  Select,
} from '@/components/ui';
import { cx } from '@/lib/cx';
import { moneyMinor } from '@/lib/format';
import {
  BOOLEAN_SAMPLE_VARIABLES,
  type BooleanSampleKey,
  ENUM_SAMPLE_VARIABLES,
  type EnumSampleKey,
  enumValuesOf,
  type PreviewSample,
} from './preview-sample';
import styles from './RulePreview.module.css';
import type { FormulaCheck } from './use-formula-check';

export type RulePreviewProps = {
  level: RuleLevel;
  check: FormulaCheck;
  sample: PreviewSample;
  onSampleChange: (patch: Partial<PreviewSample>) => void;
  onReset: () => void;
  className?: string;
};

type SampleField = {
  key: keyof PreviewSample;
  label:
    | 'length'
    | 'width'
    | 'height'
    | 'price'
    | 'waste'
    | 'surfaceArea'
    | 'totalArea';
  unit: 'unitMeters' | 'unitSquareMeters' | 'unitPercent' | 'unitDollars';
  levels: readonly RuleLevel[];
};

const PRODUCT_LEVELS = ['CATEGORY', 'MATERIAL_TYPE'] as const;
const ALL_LEVELS = ['OBJECT', 'CATEGORY', 'MATERIAL_TYPE', 'SURFACE'] as const;

const SAMPLE_FIELDS: readonly SampleField[] = [
  { key: 'lengthM', label: 'length', unit: 'unitMeters', levels: ALL_LEVELS },
  { key: 'widthM', label: 'width', unit: 'unitMeters', levels: ALL_LEVELS },
  { key: 'heightM', label: 'height', unit: 'unitMeters', levels: ALL_LEVELS },
  {
    key: 'priceUsd',
    label: 'price',
    unit: 'unitDollars',
    levels: PRODUCT_LEVELS,
  },
  {
    key: 'wastePercent',
    label: 'waste',
    unit: 'unitPercent',
    levels: PRODUCT_LEVELS,
  },
  {
    key: 'surfaceArea',
    label: 'surfaceArea',
    unit: 'unitSquareMeters',
    levels: ['SURFACE'],
  },
  {
    key: 'totalAreaSqm',
    label: 'totalArea',
    unit: 'unitSquareMeters',
    levels: ALL_LEVELS,
  },
];

const ENUM_KEYS = Object.keys(ENUM_SAMPLE_VARIABLES) as EnumSampleKey[];
const BOOLEAN_KEYS = Object.keys(
  BOOLEAN_SAMPLE_VARIABLES,
) as BooleanSampleKey[];

const FINISH_LABELS: Record<string, string> = {
  ROUGH: 'finishRough',
  PRE_FINISH: 'finishPre',
  LIVED_IN: 'finishLivedIn',
};

const SCOPE_LABELS: Record<string, string> = {
  FULL: 'scopeFull',
  PARTIAL: 'scopePartial',
};

export function RulePreview({
  level,
  check,
  sample,
  onSampleChange,
  onReset,
  className,
}: RulePreviewProps) {
  const t = useTranslations('AdminFormula.preview');
  const tVars = useTranslations('AdminFormula.vars');
  const tObject = useTranslations('ObjectStep.form');
  const format = useFormatter();
  const locale = useLocale();
  const titleId = useId();
  const { preview, previewProblem } = check;
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const { name, value } = event.currentTarget;
      setDrafts((current) => ({ ...current, [name]: value }));
      const parsed = Number(value);
      if (value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
        onSampleChange({ [name]: parsed } as Partial<PreviewSample>);
      }
    },
    [onSampleChange],
  );

  const handleBlur = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      const { name } = event.currentTarget;
      setDrafts(({ [name]: _dropped, ...rest }) => rest);
    },
    [],
  );

  const handleReset = useCallback(() => {
    setDrafts({});
    onReset();
  }, [onReset]);

  const levelVariables = new Set(
    FORMULA_VARIABLES[level].map((variable) => variable.name),
  );
  const enumVariables = new Set(Object.values(ENUM_SAMPLE_VARIABLES));

  const handleSelect = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const { name, value } = event.currentTarget;
      onSampleChange({ [name]: value } as Partial<PreviewSample>);
    },
    [onSampleChange],
  );

  const handleCheckbox = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const { name, checked } = event.currentTarget;
      onSampleChange({ [name]: checked } as Partial<PreviewSample>);
    },
    [onSampleChange],
  );

  const optionLabel = (value: string) => {
    if (value in FINISH_LABELS) return tObject(FINISH_LABELS[value] as never);
    if (value in SCOPE_LABELS) return tObject(SCOPE_LABELS[value] as never);
    return t(`options.${value}` as never);
  };

  const number = (value: number) =>
    format.number(value, { maximumFractionDigits: 3 });

  const results = preview?.error === null && preview ? preview : null;
  const resultItems = results
    ? [
        results.quantity !== null && {
          key: 'quantity',
          label: t('quantity'),
          value: number(results.quantity),
        },
        results.amountCents !== null && {
          key: 'amount',
          label: t('amount'),
          value: moneyMinor(results.amountCents, 'USD', locale),
        },
        results.laborCents !== null && {
          key: 'labor',
          label: t('labor'),
          value: moneyMinor(results.laborCents, 'USD', locale),
        },
      ].filter((item) => item !== false)
    : [];

  const displayValue = (name: string, value: number | boolean | string) => {
    if (typeof value === 'number') return number(value);
    if (typeof value === 'boolean') return value ? t('yes') : t('no');
    return enumVariables.has(name) ? optionLabel(value) : value;
  };

  const valueItems = preview
    ? [
        ...Object.entries(preview.variables).map(([name, value]) => ({
          key: `var-${name}`,
          label: tVars(`${name}.label` as never),
          value: displayValue(name, value),
        })),
        ...Object.entries(preview.coefficients).map(([key, value]) => ({
          key: `coef-${key}`,
          label: key,
          value: number(value),
        })),
      ]
    : [];

  const problem =
    previewProblem === 'DIVISION_BY_ZERO'
      ? t('divisionByZero')
      : previewProblem === 'NEGATIVE'
        ? t('negative')
        : preview?.error?.code === 'AMOUNT_OUT_OF_RANGE'
          ? t('outOfRange')
          : preview?.error
            ? t('failed')
            : null;

  return (
    <section className={cx(styles.root, className)} aria-labelledby={titleId}>
      <SectionHeader id={titleId} level={3} title={t('title')} />
      <fieldset className={styles.sample}>
        <legend className={styles.legend}>{t('sample')}</legend>
        <div className={styles.fields}>
          {SAMPLE_FIELDS.filter((field) => field.levels.includes(level)).map(
            (field) => (
              <NumberField
                key={field.key}
                name={field.key}
                label={t(field.label)}
                unit={t(field.unit)}
                min={0}
                step="any"
                value={drafts[field.key] ?? sample[field.key]}
                onChange={handleChange}
                onBlur={handleBlur}
              />
            ),
          )}
          {ENUM_KEYS.filter((key) =>
            levelVariables.has(ENUM_SAMPLE_VARIABLES[key]),
          ).map((key) => (
            <Select
              key={key}
              name={key}
              label={tVars(`${ENUM_SAMPLE_VARIABLES[key]}.label` as never)}
              value={sample[key]}
              onChange={handleSelect}
            >
              {enumValuesOf(key).map((value) => (
                <option key={value} value={value}>
                  {optionLabel(value)}
                </option>
              ))}
            </Select>
          ))}
        </div>
        <div className={styles.flags}>
          {BOOLEAN_KEYS.filter((key) =>
            levelVariables.has(BOOLEAN_SAMPLE_VARIABLES[key]),
          ).map((key) => (
            <Checkbox
              key={key}
              name={key}
              label={tVars(`${BOOLEAN_SAMPLE_VARIABLES[key]}.label` as never)}
              checked={sample[key]}
              onChange={handleCheckbox}
            />
          ))}
        </div>
        <Button onClick={handleReset}>{t('reset')}</Button>
      </fieldset>
      {problem ? (
        <Banner
          variant="error"
          title={previewProblem ? t('blocked') : undefined}
        >
          {problem}
        </Banner>
      ) : null}
      {preview === null ? (
        <p className={styles.note}>{t('incomplete')}</p>
      ) : null}
      {resultItems.length > 0 ? (
        <div className={styles.block}>
          <h4 className={styles.blockTitle}>{t('result')}</h4>
          <KeyValueGrid items={resultItems} />
        </div>
      ) : null}
      {valueItems.length > 0 ? (
        <div className={styles.block}>
          <h4 className={styles.blockTitle}>{t('values')}</h4>
          <KeyValueGrid items={valueItems} />
        </div>
      ) : null}
    </section>
  );
}
