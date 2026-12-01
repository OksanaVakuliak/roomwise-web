'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback, useId, useRef, useState } from 'react';
import {
  Banner,
  ConfirmDialog,
  LocalizedField,
  PageTitle,
  SectionHeader,
  StatusBadge,
} from '@/components/ui';
import {
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
  useUploads,
} from '@/features/admin/forms';
import { isEqual } from '@/features/admin/forms/is-equal';
import { useAdminSession } from '@/features/admin/session';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import { adminKeys } from '@/lib/admin-api/keys';
import {
  type AdminStyle,
  fetchStyle,
  useChangeStyleStatus,
  useCreateStyle,
  useDeleteStyle,
  useUpdateStyle,
} from '@/lib/admin-api/styles';
import { DefaultMaterialsMatrix } from '../DefaultMaterialsMatrix/DefaultMaterialsMatrix';
import styles from './StyleForm.module.css';
import { StyleImage } from './StyleImage';
import {
  emptyValues,
  type LocalizedValue,
  type StyleValues,
  toBody,
  toPatchBody,
  toValues,
} from './style-values';

const LIST_HREF = '/admin/styles';

type Action = 'save' | AdminStyle['status'];

type Applied = {
  id: string;
  source: StyleValues;
  revision: string | null;
  values: StyleValues;
};

export type StyleEditorProps = { current?: AdminStyle };

export function StyleEditor({ current: style }: StyleEditorProps) {
  const t = useTranslations('AdminStyles.form');
  const tFields = useTranslations('Admin.fields');
  const tStatus = useTranslations('Admin.status');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();
  const detailsId = useId();
  const imageId = useId();
  const notify = useSaveToast();
  const queryClient = useQueryClient();
  const create = useCreateStyle();
  const update = useUpdateStyle();
  const changeStatus = useChangeStyleStatus();
  const remove = useDeleteStyle();
  const { withReauth } = useAdminSession();
  const applied = useRef<Applied | null>(null);
  const serverRevision = useRef(style?.revision ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<AdminError | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [matrixBusy, setMatrixBusy] = useState(false);

  const id = style?.id;

  const fetchLatest = useCallback(async () => {
    applied.current = null;
    if (!id) throw new Error('missing');
    const latest = await fetchStyle(id);
    serverRevision.current = latest.revision;
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [id]);

  const form = useAdminForm<StyleValues>({
    initial: style ? toValues(style) : emptyValues,
    revision: style?.revision ?? null,
    fetchLatest,
  });
  const { dialog, replaceWith } = useLeaveGuard(form.dirty, {
    fallbackHref: LIST_HREF,
  });
  const { values, dirty, setField, submit } = form;
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: statusAsync } = changeStatus;
  const { mutateAsync: removeAsync } = remove;

  const describe = useCallback(
    (failure: unknown) => {
      const message = adminErrorMessage(toAdminError(failure));
      return tRoot(
        `${message.namespace}.${message.key}` as never,
        message.values as never,
      );
    },
    [tRoot],
  );

  const setImage = useCallback(
    ({ image }: { image: { id: string; card: string } }) =>
      setField('image', { imageId: image.id, previewUrl: image.card }),
    [setField],
  );
  const uploads = useUploads({
    withReauth,
    single: true,
    describe,
    onDone: setImage,
  });
  const unfinished = uploads.busy;
  const { add: addImage, remove: removeUpload } = uploads;

  const clearImage = useCallback(() => setField('image', null), [setField]);

  const resolveRevision = useCallback(
    (revision: string | null) => applied.current?.revision ?? revision ?? '',
    [],
  );

  const persist = useCallback(
    async (current: StyleValues, revision: string | null) => {
      if (applied.current && isEqual(applied.current.source, current)) {
        return applied.current;
      }
      const saved = id
        ? await withReauth(() =>
            updateAsync({
              id,
              body: toPatchBody(current, resolveRevision(revision)),
            }),
          )
        : await withReauth(() => createAsync(toBody(current)));
      serverRevision.current = saved.revision;
      const result = {
        id: saved.id,
        source: current,
        revision: saved.revision,
        values: toValues(saved),
      };
      applied.current = result;
      return result;
    },
    [id, withReauth, createAsync, updateAsync, resolveRevision],
  );

  const execute = useCallback(
    async (action: Action) => {
      if (unfinished) {
        setBlocked(true);
        return;
      }
      setBlocked(false);
      if (action === 'save') {
        const ok = await submit(persist);
        if (!ok) return;
        const created = applied.current?.id;
        applied.current = null;
        notify();
        if (!id && created) replaceWith(`${LIST_HREF}/${created}`);
        return;
      }
      if (!id) return;
      const ok = await submit(async (current, revision) => {
        let base = { revision: resolveRevision(revision), values: current };
        if (dirty || applied.current) {
          const saved = await persist(current, revision);
          base = { revision: saved.revision ?? '', values: current };
        }
        const changed = await withReauth(() =>
          statusAsync({
            id,
            body: { status: action, revision: base.revision },
          }),
        );
        serverRevision.current = changed.revision;
        return { revision: changed.revision, values: toValues(changed) };
      });
      if (!ok) return;
      applied.current = null;
      notify();
    },
    [
      unfinished,
      dirty,
      submit,
      persist,
      statusAsync,
      withReauth,
      notify,
      id,
      replaceWith,
      resolveRevision,
    ],
  );

  const onSave = useCallback(() => void execute('save'), [execute]);
  const status = style?.status;
  const onTogglePublication = useCallback(
    () => void execute(status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'),
    [execute, status],
  );
  const onArchive = useCallback(() => void execute('ARCHIVED'), [execute]);
  const openDelete = useCallback(() => setConfirmingDelete(true), []);
  const closeDelete = useCallback(() => setConfirmingDelete(false), []);
  const { adoptRevision, refreshLatest } = form;
  const matrixRevision = useCallback(() => serverRevision.current, []);
  const onMatrixSaved = useCallback(
    (revision: string, base: string) => {
      serverRevision.current = revision;
      if (applied.current?.revision === base) {
        applied.current = { ...applied.current, revision };
      }
      adoptRevision(revision, base);
    },
    [adoptRevision],
  );
  const onMatrixStale = useCallback(async () => {
    void queryClient.invalidateQueries({
      queryKey: adminKeys.area('styles', 'item', id),
    });
    await refreshLatest();
  }, [queryClient, id, refreshLatest]);

  const onDelete = useCallback(async () => {
    if (!id) return;
    setConfirmingDelete(false);
    setDeleteError(null);
    try {
      await withReauth(() => removeAsync(id));
    } catch (failure) {
      setDeleteError(toAdminError(failure));
      return;
    }
    notify();
    replaceWith(LIST_HREF);
  }, [id, removeAsync, withReauth, notify, replaceWith]);

  const onName = useCallback(
    (name: LocalizedValue) => setField('name', name),
    [setField],
  );
  const onDescription = useCallback(
    (description: LocalizedValue) => setField('description', description),
    [setField],
  );

  const failure =
    form.error && form.error.kind !== 'stale' ? form.error : deleteError;
  const message = failure ? adminErrorMessage(failure) : null;
  const time = style
    ? format.dateTime(new Date(style.updatedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
  const localizedProps = {
    languageLabels: {
      en: tFields('languages.en'),
      uk: tFields('languages.uk'),
    },
    requiredForPublishLabel: tFields('requiredForPublish'),
    requiredForPublish: true,
  };
  const errorsFor = (path: string) => ({
    en: form.errors[`${path}.en`],
    uk: form.errors[`${path}.uk`],
  });

  return (
    <div className={styles.root}>
      <div className={styles.titleRow}>
        <PageTitle>
          {style
            ? t('editTitle', { name: style.name[locale] || style.name.en })
            : t('newTitle')}
        </PageTitle>
        {style ? (
          <StatusBadge status={style.status} label={tStatus(style.status)} />
        ) : null}
      </div>
      {style && time ? (
        <p className={styles.meta}>
          {style.updatedBy
            ? t('lastChanged', { time, user: style.updatedBy.login })
            : t('lastChangedAnon', { time })}
        </p>
      ) : null}
      {form.conflict ? (
        <ConflictBanner
          changedBy={form.conflict.changedBy}
          changedAt={form.conflict.changedAt}
          revealed={form.conflictRevealed}
          differingCount={form.differing.length}
          onReveal={form.revealConflict}
          onAccept={form.acceptLatest}
          onDismiss={form.dismissConflict}
        />
      ) : null}
      {message ? (
        <Banner variant="error">
          {tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          )}
        </Banner>
      ) : null}
      {blocked && unfinished ? (
        <Banner variant="warning">{t('image.unfinished')}</Banner>
      ) : null}
      <div className={styles.form}>
        <section className={styles.section} aria-labelledby={detailsId}>
          <SectionHeader id={detailsId} title={t('sections.details')} />
          <LocalizedField
            key={`name-${form.resetKey}`}
            label={t('name')}
            value={values.name}
            onChange={onName}
            errors={errorsFor('name')}
            {...localizedProps}
          />
          <LocalizedField
            key={`description-${form.resetKey}`}
            label={t('description')}
            value={values.description}
            onChange={onDescription}
            errors={errorsFor('description')}
            multiline
            {...localizedProps}
          />
        </section>
        <section className={styles.section} aria-labelledby={imageId}>
          <SectionHeader id={imageId} title={t('sections.image')} />
          <StyleImage
            image={values.image}
            uploads={uploads.entries}
            onAdd={addImage}
            onRemove={removeUpload}
            onClear={clearImage}
          />
        </section>
        {style ? (
          <DefaultMaterialsMatrix
            styleId={style.id}
            revision={matrixRevision}
            pairs={style.pairs}
            locked={form.saving}
            onBusyChange={setMatrixBusy}
            onSaved={onMatrixSaved}
            onStale={onMatrixStale}
          />
        ) : (
          <p className={styles.meta}>{t('materialsAfterCreate')}</p>
        )}
      </div>
      <SaveBar
        dirty={dirty}
        saving={form.saving || matrixBusy}
        onSave={onSave}
        publication={
          style
            ? {
                published: style.status === 'PUBLISHED',
                onToggle: onTogglePublication,
              }
            : undefined
        }
        onArchive={style && style.status !== 'ARCHIVED' ? onArchive : undefined}
        onDelete={style ? openDelete : undefined}
      />
      <ConfirmDialog
        open={confirmingDelete}
        title={t('delete.title')}
        description={t('delete.description')}
        confirmLabel={t('delete.confirm')}
        cancelLabel={t('delete.cancel')}
        closeLabel={t('delete.close')}
        tone="danger"
        onConfirm={onDelete}
        onCancel={closeDelete}
      />
      {dialog}
    </div>
  );
}
