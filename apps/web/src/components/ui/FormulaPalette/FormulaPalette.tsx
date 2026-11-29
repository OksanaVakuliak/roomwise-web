'use client';

import {
  type ChangeEvent,
  type MouseEvent,
  useCallback,
  useId,
  useMemo,
  useState,
} from 'react';
import { cx } from '@/lib/cx';
import { DisclosureButton } from '../DisclosureButton/DisclosureButton';
import { SearchField } from '../SearchField/SearchField';
import { Tooltip } from '../Tooltip/Tooltip';
import styles from './FormulaPalette.module.css';

export type FormulaPaletteItem = {
  token: string;
  label: string;
  hint: string;
  caretBack?: number;
};

export type FormulaPaletteGroup = {
  title: string;
  items: FormulaPaletteItem[];
  defaultOpen?: boolean;
};

export type FormulaPaletteProps = {
  groups: FormulaPaletteGroup[];
  onInsert: (token: string, caretBack?: number) => void;
  searchLabel: string;
  clearSearchLabel: string;
  emptyLabel: string;
  targetLabel?: string;
  className?: string;
};

function keepFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

function matches(item: FormulaPaletteItem, query: string) {
  return [item.label, item.token, item.hint].some((text) =>
    text.toLowerCase().includes(query),
  );
}

export function FormulaPalette({
  groups,
  onInsert,
  searchLabel,
  clearSearchLabel,
  emptyLabel,
  targetLabel,
  className,
}: FormulaPaletteProps) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const needle = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          items: needle
            ? group.items.filter((item) => matches(item, needle))
            : group.items,
        }))
        .filter((group) => group.items.length > 0),
    [groups, needle],
  );

  const handleSearch = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value),
    [],
  );

  const handleClear = useCallback((value: string) => {
    if (value === '') setQuery('');
  }, []);

  const handleToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const { title } = event.currentTarget.dataset;
      if (title === undefined) return;
      const group = groups.find((entry) => entry.title === title);
      setToggled((current) => ({
        ...current,
        [title]: !(current[title] ?? group?.defaultOpen ?? false),
      }));
    },
    [groups],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const { token, caretBack } = event.currentTarget.dataset;
      if (token !== undefined) {
        onInsert(
          token,
          caretBack === undefined ? undefined : Number(caretBack),
        );
      }
    },
    [onInsert],
  );

  return (
    <div className={cx(styles.root, className)}>
      {targetLabel ? <p className={styles.target}>{targetLabel}</p> : null}
      <SearchField
        label={searchLabel}
        clearLabel={clearSearchLabel}
        onChange={handleSearch}
        onSearch={handleClear}
      />
      {visible.length === 0 ? (
        <p className={styles.empty} role="status">
          {emptyLabel}
        </p>
      ) : null}
      {visible.map((group, groupIndex) => {
        const titleId = `${id}-${groupIndex}`;
        const open = needle
          ? true
          : (toggled[group.title] ?? group.defaultOpen ?? false);
        return (
          <section
            key={group.title}
            className={styles.group}
            aria-labelledby={titleId}
          >
            <div className={styles.header}>
              <h3 id={titleId} className={styles.title}>
                {group.title}
              </h3>
              <DisclosureButton
                expanded={open}
                controls={`${titleId}-items`}
                label={group.title}
                data-title={group.title}
                onClick={handleToggle}
              />
            </div>
            <ul id={`${titleId}-items`} className={styles.list} hidden={!open}>
              {group.items.map((item) => (
                <li key={item.token}>
                  <Tooltip content={item.hint}>
                    <button
                      type="button"
                      className={styles.item}
                      onMouseDown={keepFocus}
                      data-token={item.token}
                      data-caret-back={item.caretBack}
                      onClick={handleClick}
                    >
                      <span className={styles.label}>{item.label}</span>
                      <code className={styles.token}>{item.token}</code>
                    </button>
                  </Tooltip>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
