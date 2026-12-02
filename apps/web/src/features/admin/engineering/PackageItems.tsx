'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  PageTitle,
  SidePanel,
  Skeleton,
  SortableList,
  StatusBadge,
} from '@/components/ui';
import { useSaveToast } from '@/features/admin/forms';
import { useAdminSession } from '@/features/admin/session';
import {
  type AdminPackageItem,
  useChangePackageItemStatus,
  useDeletePackageItem,
  usePackageItems,
  useReorderPackageItems,
} from '@/lib/admin-api/engineering';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import { PackageItemActions } from './PackageItemActions';
import { PackageItemForm } from './PackageItemForm';
import styles from './PackageItems.module.css';

const SKELETON_KEYS = ['s1', 's2', 's3'] as const;

type Panel = { kind: 'create' } | { kind: 'edit'; item: AdminPackageItem };

const getKey = (item: AdminPackageItem) => item.id;
const bySortOrder = (a: AdminPackageItem, b: AdminPackageItem) =>
  a.sortOrder - b.sortOrder;

export function PackageItems() {
  const t = useTranslations('AdminEngineering');
  const tStatus = useTranslations('Admin.status');
  const tLeave = useTranslations('Admin.form.leave');
  const tRoot = useTranslations();
  const format = useFormatter();
  const locale = useLocale() as 'en' | 'uk';
  const query = usePackageItems();
  const reorder = useReorderPackageItems();
  const changeStatus = useChangePackageItemStatus();
  const remove = useDeletePackageItem();
  const { withReauth } = useAdminSession();
  const notify = useSaveToast();
  const [pending, setPending] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    title: string;
    error: AdminError;
  } | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [panelDirty, setPanelDirty] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [deleting, setDeleting] = useState<AdminPackageItem | null>(null);
  const { refetch } = query;
  const { mutateAsync: reorderAsync } = reorder;
  const { mutateAsync: statusAsync } = changeStatus;
  const { mutateAsync: removeAsync } = remove;
  const retry = useCallback(() => void refetch(), [refetch]);

  const ordered = useMemo(() => {
    const items = [...(query.data ?? [])].sort(bySortOrder);
    if (!pending) return items;
    const byId = new Map(items.map((item) => [item.id, item]));
    return pending.flatMap((id) => byId.get(id) ?? []);
  }, [query.data, pending]);

  const nameOf = useCallback(
    (item: AdminPackageItem) => item.name[locale] || item.name.en,
    [locale],
  );
  const labelOf = useCallback(
    (id: UniqueIdentifier) => {
      const item = ordered.find((candidate) => candidate.id === String(id));
      return item ? nameOf(item) : '';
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
    async (next: AdminPackageItem[]) => {
      const ids = next.map((item) => item.id);
      setFailure(null);
      setPending(ids);
      try {
        await withReauth(() => reorderAsync({ ids }));
      } catch (error) {
        setFailure({
          title: t('list.reorderFailed'),
          error: toAdminError(error),
        });
        void refetch();
      } finally {
        setPending(null);
      }
    },
    [withReauth, reorderAsync, refetch, t],
  );

  const onToggle = useCallback(
    async (item: AdminPackageItem, active: boolean) => {
      setFailure(null);
      setBusy(true);
      try {
        await withReauth(() =>
          statusAsync({
            id: item.id,
            body: {
              status: active ? 'PUBLISHED' : 'ARCHIVED',
              revision: item.revision,
            },
          }),
        );
        notify({ affectsCost: true });
      } catch (error) {
        setFailure({ title: t('statusFailed'), error: toAdminError(error) });
        void refetch();
      } finally {
        setBusy(false);
      }
    },
    [withReauth, statusAsync, notify, refetch, t],
  );

  const onConfirmDelete = useCallback(async () => {
    const item = deleting;
    if (!item) return;
    setDeleting(null);
    setFailure(null);
    setBusy(true);
    try {
      await withReauth(() => removeAsync(item.id));
      notify({ affectsCost: true });
    } catch (error) {
      setFailure({ title: t('deleteFailed'), error: toAdminError(error) });
      void refetch();
    } finally {
      setBusy(false);
    }
  }, [deleting, withReauth, removeAsync, notify, refetch, t]);
  const cancelDelete = useCallback(() => setDeleting(null), []);

  const openCreate = useCallback(() => setPanel({ kind: 'create' }), []);
  const openEdit = useCallback(
    (item: AdminPackageItem) => setPanel({ kind: 'edit', item }),
    [],
  );
  const closePanel = useCallback(() => {
    setConfirmingClose(false);
    setPanel(null);
  }, []);
  const requestClose = useCallback(() => {
    if (panelDirty) setConfirmingClose(true);
    else closePanel();
  }, [panelDirty, closePanel]);
  const stayInPanel = useCallback(() => setConfirmingClose(false), []);

  const renderItem = useCallback(
    (item: AdminPackageItem) => {
      const name = nameOf(item);
      const description = item.description[locale] || item.description.en;
      return (
        <div className={styles.row}>
          <div className={styles.info}>
            <span className={styles.name}>{name}</span>
            {description ? (
              <span className={styles.description}>{description}</span>
            ) : null}
            <div className={styles.meta}>
              <StatusBadge status={item.status} label={tStatus(item.status)} />
              {item.includedInBase ? (
                <span>{t('included')}</span>
              ) : item.priceCents !== null && item.unit ? (
                <span>
                  {format.number(item.priceCents / 100, {
                    style: 'currency',
                    currency: 'USD',
                  })}
                  {' · '}
                  {t(`units.${item.unit}`)}
                </span>
              ) : null}
              <span>
                {t('updatedOn', {
                  date: format.dateTime(new Date(item.updatedAt), {
                    dateStyle: 'medium',
                  }),
                })}
              </span>
            </div>
          </div>
          <PackageItemActions
            item={item}
            name={name}
            busy={busy}
            onEdit={openEdit}
            onDelete={setDeleting}
            onToggle={onToggle}
          />
        </div>
      );
    },
    [nameOf, locale, tStatus, t, format, busy, openEdit, onToggle],
  );
  const dragLabel = useCallback(
    (item: AdminPackageItem) => t('list.drag', { name: nameOf(item) }),
    [t, nameOf],
  );
  const moveUpLabel = useCallback(
    (item: AdminPackageItem) => t('list.moveUp', { name: nameOf(item) }),
    [t, nameOf],
  );
  const moveDownLabel = useCallback(
    (item: AdminPackageItem) => t('list.moveDown', { name: nameOf(item) }),
    [t, nameOf],
  );
  const isDisabled = useCallback(
    () => pending !== null || busy,
    [pending, busy],
  );

  const addButton = (
    <Button kind="fill" onClick={openCreate}>
      {t('add')}
    </Button>
  );
  const message = failure ? adminErrorMessage(failure.error) : null;

  let body;
  if (query.error && !query.data) {
    const error = adminErrorMessage(toAdminError(query.error));
    body = (
      <Banner
        variant="error"
        title={t('loadFailed')}
        action={<Button onClick={retry}>{t('retry')}</Button>}
      >
        {tRoot(
          `${error.namespace}.${error.key}` as never,
          error.values as never,
        )}
      </Banner>
    );
  } else if (!query.data) {
    body = (
      <div className={styles.skeleton} role="status" aria-label={t('loading')}>
        {SKELETON_KEYS.map((key) => (
          <Skeleton key={key} variant="block" height="3rem" />
        ))}
      </div>
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        title={t('emptyTitle')}
        text={t('emptyText')}
        action={addButton}
      />
    );
  } else {
    body = (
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
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {addButton}
      </div>
      {failure && message ? (
        <Banner variant="error" title={failure.title}>
          {tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          )}
        </Banner>
      ) : null}
      {body}
      <SidePanel
        open={panel !== null}
        onClose={requestClose}
        title={panel?.kind === 'edit' ? t('editTitle') : t('createTitle')}
        closeLabel={t('close')}
      >
        {panel ? (
          <PackageItemForm
            key={panel.kind === 'edit' ? panel.item.id : 'create'}
            item={panel.kind === 'edit' ? panel.item : null}
            onSaved={closePanel}
            onDirtyChange={setPanelDirty}
          />
        ) : null}
      </SidePanel>
      <ConfirmDialog
        open={confirmingClose}
        title={tLeave('title')}
        description={tLeave('description')}
        confirmLabel={tLeave('confirm')}
        cancelLabel={tLeave('cancel')}
        closeLabel={tLeave('close')}
        tone="danger"
        onConfirm={closePanel}
        onCancel={stayInPanel}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={t('deleteDialog.title')}
        description={t('deleteDialog.description')}
        confirmLabel={t('deleteDialog.confirm')}
        cancelLabel={t('deleteDialog.cancel')}
        closeLabel={t('deleteDialog.close')}
        tone="danger"
        onConfirm={onConfirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
