'use client';

import type { FormulaKind, RuleLevel } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import {
  type FocusEvent,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import { FORMULA_EXAMPLES } from './formula-examples';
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
  const t = useTranslations('AdminFormula');
  const paletteId = useId();
  const introId = useId();
  const formatError = useFormatFormulaError();
  const groups = useFormulaPalette(level, check.coefficients);
  const handles = useRef<Handles>({});
  const [focused, setFocused] = useState<FormulaKind | null>(null);
  const target: FormulaKind =
    focused && check.kinds.includes(focused) ? focused : 'cost';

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
    if (kind) setFocused(kind as FormulaKind);
  }, []);

  const handleInsert = useCallback(
    (token: string, caretBack?: number) => {
      handles.current[target]?.insert(token, caretBack);
    },
    [target],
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
              {t('editor.coefficientsRetry')}
            </Button>
          }
        >
          {t('editor.coefficientsFailed')}
        </Banner>
      ) : null}
      <section className={styles.intro} aria-labelledby={introId}>
        <h3 id={introId} className={styles.introTitle}>
          {t('intro.title')}
        </h3>
        <p className={styles.introText}>{t(`intro.${level}`)}</p>
        <dl className={styles.examples}>
          {check.kinds.map((kind) => {
            const example = FORMULA_EXAMPLES[level][kind];
            return example ? (
              <div key={kind} className={styles.example}>
                <dt>{t(`editor.${kind}`)}</dt>
                <dd>
                  <code className={styles.code}>{example}</code>
                </dd>
              </div>
            ) : null;
          })}
        </dl>
      </section>
      <div className={styles.fields}>
        {check.kinds.map((kind) => (
          <div key={kind} data-kind={kind} onFocus={handleFocus}>
            <FormulaField
              name={kind}
              label={t(`editor.${kind}`)}
              hint={t(`editor.${kind}Hint`)}
              value={values[kind]}
              onChange={handlers[kind]}
              errors={check.errors[kind]}
              formatError={formatError}
              goToErrorLabel={t('editor.goToError')}
              onInsertRef={bindings[kind]}
              disabled={disabled}
            />
          </div>
        ))}
      </div>
      <section className={styles.palette} aria-labelledby={paletteId}>
        <SectionHeader
          id={paletteId}
          level={3}
          title={t('editor.paletteTitle')}
        />
        <p className={styles.note}>{t('editor.paletteHint')}</p>
        <FormulaPalette
          groups={groups}
          onInsert={handleInsert}
          searchLabel={t('editor.searchLabel')}
          clearSearchLabel={t('editor.clearSearch')}
          emptyLabel={t('editor.paletteEmpty')}
          targetLabel={t('editor.targetLabel', { name: t(`editor.${target}`) })}
        />
      </section>
    </div>
  );
}
