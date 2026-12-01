'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import {
  Banner,
  Button,
  ImageWithFallback,
  SearchField,
  SidePanel,
  Skeleton,
} from '@/components/ui';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { type AdminProductRow, useProducts } from '@/lib/admin-api/products';
import styles from './ProductPicker.module.css';

const PAGE_SIZE = 100;

export type ProductPickerProps = {
  open: boolean;
  categoryId: string;
  categoryName: string;
  roomName: string;
  currentProductId: string | null;
  saving: boolean;
  error: string | null;
  onPick: (productId: string | null) => void;
  onClose: () => void;
};

type OptionProps = {
  product: AdminProductRow;
  name: string;
  selected: boolean;
  disabled: boolean;
  selectedLabel: string;
  onPick: (productId: string) => void;
};

function Option({
  product,
  name,
  selected,
  disabled,
  selectedLabel,
  onPick,
}: OptionProps) {
  const pick = useCallback(() => onPick(product.id), [onPick, product.id]);
  return (
    <li>
      <button
        type="button"
        className={styles.option}
        aria-current={selected ? 'true' : undefined}
        disabled={disabled}
        onClick={pick}
      >
        <span className={styles.thumb}>
          <ImageWithFallback src={product.image?.thumb} name={name} ratio="1" />
        </span>
        <span className={styles.name}>{name}</span>
        {selected ? (
          <span className={styles.badge}>{selectedLabel}</span>
        ) : null}
      </button>
    </li>
  );
}

export function ProductPicker({
  open,
  categoryId,
  categoryName,
  roomName,
  currentProductId,
  saving,
  error,
  onPick,
  onClose,
}: ProductPickerProps) {
  const t = useTranslations('AdminStyles.picker');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const [search, setSearch] = useState('');
  const query = useProducts({
    categoryId,
    status: 'PUBLISHED',
    q: search.trim() || undefined,
    pageSize: PAGE_SIZE,
  });
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const clear = useCallback(() => onPick(null), [onPick]);
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  let body;
  if (query.error && !query.data) {
    const message = adminErrorMessage(toAdminError(query.error));
    body = (
      <Banner
        variant="error"
        title={t('loadFailed')}
        action={<Button onClick={retry}>{t('retry')}</Button>}
      >
        {tRoot(
          `${message.namespace}.${message.key}` as never,
          message.values as never,
        )}
      </Banner>
    );
  } else if (query.isPending) {
    body = (
      <div role="status" aria-label={t('loading')}>
        <Skeleton variant="block" height="3rem" />
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <p className={styles.empty}>
        {search.trim() ? t('noResults') : t('empty')}
      </p>
    );
  } else {
    body = (
      <ul className={styles.list}>
        {items.map((product) => (
          <Option
            key={product.id}
            product={product}
            name={product.name[locale] || product.name.en}
            selected={product.id === currentProductId}
            disabled={saving}
            selectedLabel={t('selected')}
            onPick={onPick}
          />
        ))}
      </ul>
    );
    if (total > items.length) {
      body = (
        <>
          {body}
          <p className={styles.empty}>
            {t('truncated', { shown: items.length, total })}
          </p>
        </>
      );
    }
  }

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={t('title', { category: categoryName })}
      closeLabel={t('close')}
    >
      <div className={styles.root}>
        <p className={styles.room}>{roomName}</p>
        {error ? <Banner variant="error">{error}</Banner> : null}
        <SearchField
          label={t('search')}
          clearLabel={t('clearSearch')}
          onSearch={setSearch}
        />
        {currentProductId ? (
          <Button kind="outline" disabled={saving} onClick={clear}>
            {t('clear')}
          </Button>
        ) : null}
        {body}
      </div>
    </SidePanel>
  );
}
