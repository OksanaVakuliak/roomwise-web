'use client';

import type { FormulaError } from '@roomwise/calc-engine';
import {
  type ChangeEvent,
  type Ref,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';
import { cx } from '@/lib/cx';
import { mergeDescribedBy } from '@/lib/form';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import styles from './FormulaField.module.css';

export type FormulaFieldHandle = {
  insert: (token: string, caretBack?: number) => void;
};

export type FormulaFieldProps = {
  value: string;
  onChange: (value: string) => void;
  errors: FormulaError[];
  label: string;
  goToErrorLabel: string;
  formatError?: (error: FormulaError) => string;
  onInsertRef?: Ref<FormulaFieldHandle>;
  hint?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
};

function errorKey(error: FormulaError) {
  return `${error.code}-${error.position}-${error.length}`;
}

export function FormulaField({
  value,
  onChange,
  errors,
  label,
  goToErrorLabel,
  formatError,
  onInsertRef,
  hint,
  id,
  name,
  disabled,
  className,
}: FormulaFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const errorsId = useId();
  const first = errors[0];

  useImperativeHandle(
    onInsertRef,
    () => ({
      insert(token, caretBack = 0) {
        const input = inputRef.current;
        const start = input?.selectionStart ?? value.length;
        const end = input?.selectionEnd ?? start;
        pendingCaret.current = start + token.length - caretBack;
        onChange(value.slice(0, start) + token + value.slice(end));
      },
    }),
    [value, onChange],
  );

  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    const input = inputRef.current;
    if (caret === null || !input) return;
    pendingCaret.current = null;
    input.focus();
    input.setSelectionRange(caret, caret);
  });

  const goToError = useCallback(() => {
    const input = inputRef.current;
    if (!input || !first) return;
    input.focus();
    input.setSelectionRange(first.position, first.position + first.length);
  }, [first]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    [onChange],
  );

  return (
    <FormField
      id={id}
      label={label}
      hint={hint}
      className={cx(styles.root, className)}
    >
      {(control) => (
        <>
          <input
            ref={inputRef}
            id={control.id}
            name={name}
            type="text"
            value={value}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            className={styles.control}
            aria-invalid={first ? true : undefined}
            aria-describedby={mergeDescribedBy(
              control['aria-describedby'],
              first ? errorsId : undefined,
            )}
            onChange={handleChange}
          />
          {first ? (
            <>
              <div className={styles.markers} aria-hidden="true">
                {errors.map((error) => (
                  <span key={errorKey(error)} className={styles.marker}>
                    {' '.repeat(error.position) +
                      '^'.repeat(Math.max(1, error.length))}
                  </span>
                ))}
              </div>
              <div className={styles.errors}>
                <ul id={errorsId} className={styles.list}>
                  {errors.map((error) => (
                    <li key={errorKey(error)} className={styles.message}>
                      {formatError ? formatError(error) : error.code}
                    </li>
                  ))}
                </ul>
                <Button onClick={goToError}>{goToErrorLabel}</Button>
              </div>
            </>
          ) : null}
        </>
      )}
    </FormField>
  );
}
