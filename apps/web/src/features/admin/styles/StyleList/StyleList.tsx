'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  ImageWithFallback,
  PageTitle,
  Skeleton,
  SortableList,
  StatusBadge,
} from '@/components/ui';
import { useAdminSession } from '@/features/admin/session';
import { Link } from '@/i18n/navigation';
import { useRoomTypes } from '@/lib/admin-api/catalog';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import {
  type AdminStyleRow,
  useReorderStyles,
  useStyles,
} from '@/lib/admin-api/styles';
import styles from './StyleList.module.css';

const getKey = (style: AdminStyleRow) => style.id;
const bySortOrder = (a: AdminStyleRow, b: AdminStyleRow) =>
  a.sortOrder - b.sortOrder;

function fillPercent(total: number, unfilled: number) {
  const percent = Math.floor(((total - unfilled) / total) * 100);
  return Math.min(Math.max(percent, 0), 100);
}

export function StyleList() {
  const t = useTranslations('AdminStyles');
  const tStatus = useTranslations('Admin.status');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const query = useStyles();
  const roomTypes = useRoomTypes();
  const reorder = useReorderStyles();
  const { withReauth } = useAdminSession();
  const [pending, setPending] = useState<string[] | null>(null);
  const [failure, setFailure] = useState<AdminError | null>(null);
  const { refetch } = query;
  const { mutateAsync } = reorder;
  const retry = useCallback(() => void refetch(), [refetch]);

  const totalPairs = useMemo(
    () =>
      (roomTypes.data ?? []).reduce(
        (sum, roomType) => sum + roomType.categories.length,
        0,
      ),
    [roomTypes.data],
  );

  const ordered = useMemo(() => {
    const items = [...(query.data ?? [])].sort(bySortOrder);
    if (!pending) return items;
    const byId = new Map(items.map((style) => [style.id, style]));
    return pending.flatMap((id) => byId.get(id) ?? []);
  }, [query.data, pending]);

  const nameOf = useCallback(
    (style: AdminStyleRow) => style.name[locale] || style.name.en,
    [locale],
  );
  const labelOf = useCallback(
    (id: UniqueIdentifier) => {
      const style = ordered.find((item) => item.id === String(id));
      return style ? nameOf(style) : '';
    },
    [ordered, nameOf],
  );
  const positionOf = useCallback(
    (id: UniqueIdentifier) =>
      ordered.findIndex((item) => item.id === String(id)) + 1,
    [ordered],
  );
  const total = ordered.length;
  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) =>
        t('list.pickedUp', {
          name: labelOf(active.id),
          position: positionOf(active.id),
          total,
        }),
      onDragOver: ({ active, over }) =>
        over
          ? t('list.movedOver', {
              name: labelOf(active.id),
              position: positionOf(over.id),
              total,
            })
          : undefined,
      onDragEnd: ({ active, over }) =>
        t('list.dropped', {
          name: labelOf(active.id),
          position: positionOf(over ? over.id : active.id),
          total,
        }),
      onDragCancel: ({ active }) =>
        t('list.cancelled', { name: labelOf(active.id) }),
    }),
    [t, labelOf, positionOf, total],
  );

  const onReorder = useCallback(
    async (next: AdminStyleRow[]) => {
      const styleIds = next.map((style) => style.id);
      setFailure(null);
      setPending(styleIds);
      try {
        await withReauth(() => mutateAsync({ styleIds }));
      } catch (error) {
        setFailure(toAdminError(error));
        void refetch();
      } finally {
        setPending(null);
      }
    },
    [withReauth, mutateAsync, refetch],
  );

  const renderItem = useCallback(
    (style: AdminStyleRow) => (
      <div className={styles.row}>
        <span className={styles.thumb}>
          <ImageWithFallback
            src={style.image?.thumb}
            name={nameOf(style)}
            ratio="1"
          />
        </span>
        <div className={styles.info}>
          <Link className={styles.name} href={`/admin/styles/${style.id}`}>
            {nameOf(style)}
          </Link>
          <div className={styles.meta}>
            <StatusBadge status={style.status} label={tStatus(style.status)} />
            {totalPairs > 0 ? (
              <span className={styles.fill}>
                {t('list.fill', {
                  percent: fillPercent(totalPairs, style.unfilledPairs),
                })}
              </span>
            ) : null}
            <span className={styles.pairs}>
              {style.unfilledPairs > 0
                ? t('list.unfilled', { count: style.unfilledPairs })
                : t('list.complete')}
            </span>
            {style.unavailablePairs > 0 ? (
              <StatusBadge
                status="REJECTED"
                label={t('list.unavailable', { count: style.unavailablePairs })}
              />
            ) : null}
          </div>
        </div>
      </div>
    ),
    [nameOf, tStatus, t, totalPairs],
  );
  const dragLabel = useCallback(
    (style: AdminStyleRow) => t('list.drag', { name: nameOf(style) }),
    [t, nameOf],
  );
  const moveUpLabel = useCallback(
    (style: AdminStyleRow) => t('list.moveUp', { name: nameOf(style) }),
    [t, nameOf],
  );
  const moveDownLabel = useCallback(
    (style: AdminStyleRow) => t('list.moveDown', { name: nameOf(style) }),
    [t, nameOf],
  );
  const isDisabled = useCallback(() => pending !== null, [pending]);

  const addLink = <ButtonLink href="/admin/styles/new">{t('add')}</ButtonLink>;
  const message = failure ? adminErrorMessage(failure) : null;

  let body;
  if (query.error && !query.data) {
    const error = adminErrorMessage(toAdminError(query.error));
    body = (
      <Banner
        variant="error"
        title={t('list.loadFailed')}
        action={<Button onClick={retry}>{t('list.retry')}</Button>}
      >
        {tRoot(
          `${error.namespace}.${error.key}` as never,
          error.values as never,
        )}
      </Banner>
    );
  } else if (!query.data) {
    body = (
      <div role="status" aria-label={t('list.loading')}>
        <Skeleton variant="block" height="3rem" />
      </div>
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        title={t('empty.title')}
        text={t('empty.text')}
        action={addLink}
      />
    );
  } else {
    body = (
      <>
        {message ? (
          <Banner variant="error" title={t('list.reorderFailed')}>
            {tRoot(
              `${message.namespace}.${message.key}` as never,
              message.values as never,
            )}
          </Banner>
        ) : null}
        <SortableList
          items={ordered}
          getKey={getKey}
          renderItem={renderItem}
          onReorder={onReorder}
          label={t('title')}
          dragLabel={dragLabel}
          moveUpLabel={moveUpLabel}
          moveDownLabel={moveDownLabel}
          announcements={announcements}
          screenReaderInstructions={t('list.instructions')}
          isDisabled={isDisabled}
        />
      </>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {addLink}
      </div>
      {body}
    </div>
  );
}
