'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useLocale, useTranslations } from 'next-intl';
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
} from '@/components/ui';
import { useSaveToast } from '@/features/admin/forms';
import { useAdminSession } from '@/features/admin/session';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import {
  type AdminOption,
  type OptionKind,
  useChangeOptionStatus,
  useDeleteOption,
  useOptions,
  useReorderOptions,
} from '@/lib/admin-api/options';
import { OptionForm } from './OptionForm';
import { OptionRow } from './OptionRow';
import styles from './Options.module.css';

const SKELETON_KEYS = ['s1', 's2', 's3'] as const;

type Panel = { kind: 'create' } | { kind: 'edit'; item: AdminOption };

const getKey = (item: AdminOption) => item.id;
const bySortOrder = (a: AdminOption, b: AdminOption) =>
  a.sortOrder - b.sortOrder;

type OptionsProps = { kind: OptionKind };

export function Options({ kind }: OptionsProps) {
  const t = useTranslations('AdminOptions');
  const tLeave = useTranslations('Admin.form.leave');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const query = useOptions(kind);
  const reorder = useReorderOptions();
  const changeStatus = useChangeOptionStatus();
  const remove = useDeleteOption();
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
  const [deleting, setDeleting] = useState<AdminOption | null>(null);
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
    (item: AdminOption) => item.name[locale] || item.name.en,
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
    async (next: AdminOption[]) => {
      const ids = next.map((item) => item.id);
      setFailure(null);
      setPending(ids);
      try {
        await withReauth(() => reorderAsync({ kind, ids }));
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
    [kind, withReauth, reorderAsync, refetch, t],
  );

  const onToggle = useCallback(
    async (item: AdminOption, active: boolean) => {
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
    (item: AdminOption) => setPanel({ kind: 'edit', item }),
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
    (option: AdminOption) => (
      <OptionRow
        option={option}
        busy={busy}
        onEdit={openEdit}
        onDelete={setDeleting}
        onToggle={onToggle}
      />
    ),
    [busy, openEdit, onToggle],
  );
  const dragLabel = useCallback(
    (item: AdminOption) => t('list.drag', { name: nameOf(item) }),
    [t, nameOf],
  );
  const moveUpLabel = useCallback(
    (item: AdminOption) => t('list.moveUp', { name: nameOf(item) }),
    [t, nameOf],
  );
  const moveDownLabel = useCallback(
    (item: AdminOption) => t('list.moveDown', { name: nameOf(item) }),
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
        text={t(`emptyTexts.${kind}`)}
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
        label={t(`titles.${kind}`)}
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
        <PageTitle>{t(`titles.${kind}`)}</PageTitle>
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
          <OptionForm
            key={panel.kind === 'edit' ? panel.item.id : 'create'}
            kind={kind}
            option={panel.kind === 'edit' ? panel.item : null}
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
