'use client';

import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { mergeControl } from '@/lib/form';
import { FormField } from '../FormField/FormField';
import { Icon } from '../Icon/Icon';
import type { TextFieldProps } from '../TextField/TextField';
import styles from './SearchField.module.css';

const SEARCH_DELAY_MS = 300;

export type SearchFieldProps = Omit<
  TextFieldProps,
  'type' | 'value' | 'loading' | 'loadingLabel' | 'ref' | 'hint' | 'error'
> & {
  clearLabel: string;
  onSearch?: (value: string) => void;
};

export function SearchField({
  label,
  id,
  required,
  readOnly,
  clearLabel,
  onSearch,
  onChange,
  defaultValue,
  className,
  ...rest
}: SearchFieldProps) {
  const [value, setValue] = useState(String(defaultValue ?? ''));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onSearch);
  latest.current = onSearch;

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const next = event.target.value;
      setValue(next);
      onChange?.(event);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => latest.current?.(next), SEARCH_DELAY_MS);
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    clearTimeout(timer.current);
    setValue('');
    latest.current?.('');
    input.current?.focus();
  }, []);

  return (
    <FormField id={id} label={label} required={required} className={className}>
      {(control) => (
        <div className={styles.wrap}>
          <input
            {...rest}
            {...mergeControl(control, rest)}
            ref={input}
            type="search"
            value={value}
            readOnly={readOnly}
            onChange={handleChange}
            className={styles.control}
          />
          {value ? (
            <button
              type="button"
              className={styles.clear}
              aria-label={clearLabel}
              onClick={handleClear}
            >
              <Icon name="close" size="md" />
            </button>
          ) : null}
        </div>
      )}
    </FormField>
  );
}
