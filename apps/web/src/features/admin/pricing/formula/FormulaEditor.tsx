'use client';

import type { FormulaKind, RuleLevel } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { type FocusEvent, useCallback, useId, useMemo, useRef } from 'react';
import {
  Banner,
  Button,
  FormulaField,
  type FormulaFieldHandle,
  FormulaPalette,
  SectionHeader,
} from '@/components/ui';
import { cx } from '@/lib/cx';
import styles from './FormulaEditor.module.css';
import type { FormulaValues } from './formula-kinds';
import { useFormatFormulaError } from './use-format-formula-error';
import type { FormulaCheck } from './use-formula-check';
import { useFormulaPalette } from './use-formula-palette';

export type FormulaEditorProps = {
  level: RuleLevel;
  values: FormulaValues;
  onChange: (kind: FormulaKind, value: string) => void;
  check: FormulaCheck;
  disabled?: boolean;
  className?: string;
};

type Handles = Partial<Record<FormulaKind, FormulaFieldHandle | null>>;

export function FormulaEditor({
  level,
  values,
  onChange,
  check,
  disabled,
  className,
}: FormulaEditorProps) {
  const t = useTranslations('AdminFormula.editor');
  const paletteId = useId();
  const formatError = useFormatFormulaError();
  const groups = useFormulaPalette(level, check.coefficients);
  const handles = useRef<Handles>({});
  const lastFocused = useRef<FormulaKind | null>(null);

  const bindings = useMemo(
    () =>
      Object.fromEntries(
        check.kinds.map((kind) => [
          kind,
          (handle: FormulaFieldHandle | null) => {
            handles.current[kind] = handle;
          },
        ]),
      ) as Record<FormulaKind, (handle: FormulaFieldHandle | null) => void>,
    [check.kinds],
  );

  const handleFocus = useCallback((event: FocusEvent<HTMLElement>) => {
    const { kind } = event.currentTarget.dataset;
    if (kind) lastFocused.current = kind as FormulaKind;
  }, []);

  const handleInsert = useCallback(
    (token: string, caretBack?: number) => {
      const target =
        lastFocused.current && check.kinds.includes(lastFocused.current)
          ? lastFocused.current
          : 'cost';
      handles.current[target]?.insert(token, caretBack);
    },
    [check.kinds],
  );

  const handlers = useMemo(
    () =>
      Object.fromEntries(
        check.kinds.map((kind) => [
          kind,
          (value: string) => onChange(kind, value),
        ]),
      ) as Record<FormulaKind, (value: string) => void>,
    [check.kinds, onChange],
  );

  return (
    <div className={cx(styles.root, className)}>
      {check.coefficientsStatus === 'error' ? (
        <Banner
          variant="error"
          action={
            <Button onClick={check.retryCoefficients}>
              {t('coefficientsRetry')}
            </Button>
          }
        >
          {t('coefficientsFailed')}
        </Banner>
      ) : null}
      <div className={styles.fields}>
        {check.kinds.map((kind) => (
          <div key={kind} data-kind={kind} onFocus={handleFocus}>
            <FormulaField
              name={kind}
              label={t(kind)}
              hint={t(`${kind}Hint`)}
              value={values[kind]}
              onChange={handlers[kind]}
              errors={check.errors[kind]}
              formatError={formatError}
              goToErrorLabel={t('goToError')}
              onInsertRef={bindings[kind]}
              disabled={disabled}
            />
          </div>
        ))}
      </div>
      <section className={styles.palette} aria-labelledby={paletteId}>
        <SectionHeader id={paletteId} level={3} title={t('paletteTitle')} />
        <p className={styles.note}>{t('paletteHint')}</p>
        <FormulaPalette groups={groups} onInsert={handleInsert} />
      </section>
    </div>
  );
}
