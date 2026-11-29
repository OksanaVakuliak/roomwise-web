'use client';

import type { FormulaError } from '@roomwise/calc-engine';
import {
  type ChangeEvent,
  type CSSProperties,
  type Ref,
  type SyntheticEvent,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cx } from '@/lib/cx';
import { mergeDescribedBy } from '@/lib/form';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import styles from './FormulaField.module.css';
import {
  buildSegments,
  errorRanges,
  spaceInsertion,
  type TextRange,
} from './formula-text';

const DEFAULT_ROWS = 3;

export type FormulaFieldHandle = {
  insert: (token: string, caretBack?: number) => void;
};

export type FormulaFieldProps = {
  value: string;
  onChange: (value: string) => void;
  errors: FormulaError[];
  label: string;
  goToErrorLabel: string;
  formatError?: (error: FormulaError, value: string) => string;
  onInsertRef?: Ref<FormulaFieldHandle>;
  hint?: string;
  id?: string;
  name?: string;
  rows?: number;
  disabled?: boolean;
  className?: string;
};

type Pending = { caret: number; flash: TextRange };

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
  rows = DEFAULT_ROWS,
  disabled,
  className,
}: FormulaFieldProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const selection = useRef<TextRange | null>(null);
  const pending = useRef<Pending | null>(null);
  const [flash, setFlash] = useState<TextRange | null>(null);
  const errorsId = useId();
  const first = errors[0];

  const ranges = useMemo(
    () => errorRanges(errors, value.length),
    [errors, value.length],
  );
  const segments = useMemo(
    () => buildSegments(value, ranges, flash),
    [value, ranges, flash],
  );
  const endMarker = ranges.some((range) => range.start >= value.length);

  const remember = useCallback(() => {
    const input = inputRef.current;
    if (input) {
      selection.current = {
        start: input.selectionStart,
        end: input.selectionEnd,
      };
    }
  }, []);

  const revealMark = useCallback(() => {
    mirrorRef.current
      ?.querySelector('mark')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  useImperativeHandle(
    onInsertRef,
    () => ({
      insert(token, caretBack = 0) {
        const input = inputRef.current;
        const known =
          input && document.activeElement === input
            ? { start: input.selectionStart, end: input.selectionEnd }
            : selection.current;
        const start = Math.min(known?.start ?? value.length, value.length);
        const end = Math.min(known?.end ?? start, value.length);
        const { lead, trail } = spaceInsertion(value, start, end, token);
        const tokenEnd = start + lead.length + token.length;
        pending.current = {
          caret: tokenEnd - caretBack,
          flash: { start: start + lead.length, end: tokenEnd },
        };
        onChange(
          value.slice(0, start) + lead + token + trail + value.slice(end),
        );
      },
    }),
    [value, onChange],
  );

  useLayoutEffect(() => {
    const next = pending.current;
    const input = inputRef.current;
    if (next === null || !input) return;
    pending.current = null;
    input.focus();
    input.setSelectionRange(next.caret, next.caret);
    selection.current = { start: next.caret, end: next.caret };
    setFlash(next.flash);
  });

  useLayoutEffect(() => {
    if (flash) revealMark();
  }, [flash, revealMark]);

  const goToError = useCallback(() => {
    const input = inputRef.current;
    if (!input || !first) return;
    input.focus();
    input.setSelectionRange(first.position, first.position + first.length);
    remember();
    revealMark();
  }, [first, remember, revealMark]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      setFlash(null);
      onChange(event.target.value);
    },
    [onChange],
  );

  const handleSelect = useCallback(
    (event: SyntheticEvent<HTMLTextAreaElement>) => {
      const { selectionStart, selectionEnd } = event.currentTarget;
      selection.current = { start: selectionStart, end: selectionEnd };
    },
    [],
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
          <div
            className={styles.box}
            style={{ '--rows': rows } as CSSProperties}
            data-invalid={first ? true : undefined}
            data-disabled={disabled ? true : undefined}
          >
            <div
              ref={mirrorRef}
              className={cx(styles.text, styles.mirror)}
              aria-hidden="true"
              data-testid="formula-mirror"
            >
              {segments.map((segment) =>
                segment.error || segment.flash ? (
                  <mark
                    key={segment.start}
                    className={cx(
                      segment.error && styles.error,
                      segment.flash && styles.flash,
                    )}
                    data-error={segment.error ? true : undefined}
                    data-flash={segment.flash ? true : undefined}
                  >
                    {segment.text}
                  </mark>
                ) : (
                  segment.text
                ),
              )}
              {endMarker ? (
                <mark className={styles.error} data-error>
                  {' '}
                </mark>
              ) : null}
              {'​'}
            </div>
            <textarea
              ref={inputRef}
              id={control.id}
              name={name}
              value={value}
              disabled={disabled}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              className={cx(styles.text, styles.control)}
              aria-invalid={first ? true : undefined}
              aria-describedby={mergeDescribedBy(
                control['aria-describedby'],
                first ? errorsId : undefined,
              )}
              onChange={handleChange}
              onSelect={handleSelect}
              onBlur={remember}
            />
          </div>
          {first ? (
            <div className={styles.errors}>
              <ul id={errorsId} className={styles.list}>
                {errors.map((error) => (
                  <li key={errorKey(error)} className={styles.message}>
                    {formatError ? formatError(error, value) : error.code}
                  </li>
                ))}
              </ul>
              <Button onClick={goToError}>{goToErrorLabel}</Button>
            </div>
          ) : null}
        </>
      )}
    </FormField>
  );
}
