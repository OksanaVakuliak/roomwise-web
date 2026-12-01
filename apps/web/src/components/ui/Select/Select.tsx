'use client';

import {
  type ChangeEvent,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useRef,
  useSyncExternalStore,
} from 'react';
import { mergeControl } from '@/lib/form';
import { FormField } from '../FormField/FormField';
import { Icon } from '../Icon/Icon';
import styles from './Select.module.css';

export type SelectProps = Omit<ComponentProps<'select'>, 'children'> & {
  label: string;
  placeholder?: string;
  hint?: string;
  hideLabel?: boolean;
  error?: string;
  loading?: boolean;
  loadingLabel?: string;
  children: ComponentProps<'select'>['children'];
};

const subscribe = () => () => {};
let customSelectSupport: boolean | undefined;
const supportsCustomSelect = () => {
  if (customSelectSupport === undefined) {
    const probe = document.createElement('select');
    const group = document.createElement('div');
    group.append(document.createElement('option'));
    probe.append(group);
    customSelectSupport =
      probe.options.length === 1 && CSS.supports('appearance', 'base-select');
  }
  return customSelectSupport;
};
const onServer = () => false;

export function Select({
  label,
  placeholder,
  hint,
  hideLabel,
  error,
  loading,
  loadingLabel,
  required,
  id,
  className,
  disabled,
  defaultValue,
  value,
  children,
  onMouseDown,
  onKeyDown,
  onChange,
  ...rest
}: SelectProps) {
  const initial =
    value === undefined && defaultValue === undefined && placeholder
      ? ''
      : defaultValue;

  const customSelect = useSyncExternalStore(
    subscribe,
    supportsCustomSelect,
    onServer,
  );

  const lastValue = useRef(String(value ?? defaultValue ?? ''));
  if (value !== undefined) {
    lastValue.current = String(value);
  }

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      if (loading) {
        event.target.value = lastValue.current;
        return;
      }
      lastValue.current = event.target.value;
      onChange?.(event);
    },
    [loading, onChange],
  );

  const handleMouseDown = useCallback(
    (event: MouseEvent<HTMLSelectElement>) => {
      if (loading) {
        event.preventDefault();
      }
      onMouseDown?.(event);
    },
    [loading, onMouseDown],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLSelectElement>) => {
      if (loading && event.key !== 'Tab') {
        event.preventDefault();
      }
      onKeyDown?.(event);
    },
    [loading, onKeyDown],
  );

  return (
    <FormField
      id={id}
      label={label}
      hint={hint}
      hideLabel={hideLabel}
      error={error}
      required={required}
      loading={loading}
      loadingLabel={loadingLabel}
      className={className}
    >
      {(control) => (
        <span className={styles.wrap}>
          <select
            {...rest}
            {...mergeControl(control, rest)}
            value={value}
            defaultValue={initial}
            disabled={disabled}
            aria-disabled={loading ? true : undefined}
            onMouseDown={handleMouseDown}
            onKeyDown={handleKeyDown}
            onChange={handleChange}
            className={styles.control}
          >
            {customSelect ? (
              <div className={styles.scroller}>
                {placeholder ? (
                  <option value="" disabled>
                    {placeholder}
                  </option>
                ) : null}
                {children}
              </div>
            ) : (
              <>
                {placeholder ? (
                  <option value="" disabled>
                    {placeholder}
                  </option>
                ) : null}
                {children}
              </>
            )}
          </select>
          <Icon name="chevronDown" className={styles.chevron} />
        </span>
      )}
    </FormField>
  );
}
