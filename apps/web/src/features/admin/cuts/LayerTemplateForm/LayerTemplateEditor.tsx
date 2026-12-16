'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Banner,
  Button,
  ConfirmDialog,
  LocalizedField,
  type LocalizedValue,
  PageTitle,
  SectionHeader,
  Select,
  SortableList,
  StatusBadge,
} from '@/components/ui';
import {
  type AdminFormSave,
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
} from '@/features/admin/forms';
import { isEqual } from '@/features/admin/forms/is-equal';
import { useAdminSession } from '@/features/admin/session';
import { useRouter } from '@/i18n/navigation';
import { useCategories, useMaterialTypes } from '@/lib/admin-api/catalog';
import { useCoefficients } from '@/lib/admin-api/coefficients';
import {
  type AdminLayerTemplate,
  fetchLayerTemplate,
  useChangeLayerTemplateStatus,
  useCreateLayerTemplate,
  useDeleteLayerTemplate,
  useUpdateLayerTemplate,
} from '@/lib/admin-api/cuts';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
  withFieldPaths,
} from '@/lib/admin-api/errors';
import { useOptions } from '@/lib/admin-api/options';
import { useRules } from '@/lib/admin-api/rules';
import { LayerRow, type TargetOptions } from './LayerRow';
import styles from './LayerTemplateForm.module.css';
import {
  assertValid,
  comparable,
  emptyValues,
  type LayerValue,
  MAX_LAYERS,
  newLayer,
  type Status,
  SURFACES,
  type Surface,
  type TemplateValues,
  toCreateBody,
  toPatchBody,
  toValuePath,
  toValues,
} from './layer-values';

const LIST_HREF = '/admin/cuts/layer-templates';
const LAYER_FIELD =
  /^layers\.\d+\.(key|name\.(en|uk)|thickness|targetId|existingFrom|heatedFloor|whenOptionId)$/;

const isRendered = (path: string) =>
  path === 'layers' ||
  path === 'name.en' ||
  path === 'name.uk' ||
  LAYER_FIELD.test(path);

type Applied = {
  source: TemplateValues;
  revision: string;
  values: TemplateValues;
};

type LayerTemplateEditorProps = { template?: AdminLayerTemplate };

export function LayerTemplateEditor({ template }: LayerTemplateEditorProps) {
  const t = useTranslations('AdminCuts.templates.form');
  const cuts = useTranslations('AdminCuts');
  const tFields = useTranslations('Admin.fields');
  const tStatus = useTranslations('Admin.status');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();
  const router = useRouter();
  const detailsId = useId();
  const layersId = useId();
  const notify = useSaveToast();
  const create = useCreateLayerTemplate();
  const update = useUpdateLayerTemplate();
  const changeStatus = useChangeLayerTemplateStatus();
  const remove = useDeleteLayerTemplate();
  const { withReauth } = useAdminSession();
  const categories = useCategories();
  const materialTypes = useMaterialTypes();
  const coefficients = useCoefficients();
  const rules = useRules();
  const options = useOptions('ENGINEERING');
  const additionalOptions = useOptions('ADDITIONAL');
  const applied = useRef<Applied | null>(null);
  const counter = useRef(0);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<AdminError | null>(null);

  const id = template?.id;

  const fetchLatest = useCallback(async () => {
    applied.current = null;
    if (!id) throw new Error('missing');
    const latest = await fetchLayerTemplate(id);
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [id]);

  const initial = useMemo(
    () => (template ? toValues(template) : emptyValues),
    [template],
  );
  const form = useAdminForm<TemplateValues>({
    initial,
    revision: template?.revision ?? null,
    fetchLatest,
    comparable,
  });
  const { dialog, allowLeave } = useLeaveGuard(form.dirty, {
    fallbackHref: LIST_HREF,
  });
  const { values, dirty, setField, setValues, clearError, errors } = form;
  const { submit: submitForm } = form;
  const submit = useCallback(
    (save: AdminFormSave<TemplateValues>) =>
      submitForm(withFieldPaths(save, toValuePath)),
    [submitForm],
  );
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: statusAsync } = changeStatus;
  const { mutateAsync: removeAsync } = remove;

  const persist = useCallback(
    async (current: TemplateValues, revision: string | null) => {
      assertValid(current, false);
      if (applied.current && isEqual(applied.current.source, current)) {
        return applied.current;
      }
      const saved = id
        ? await withReauth(() =>
            updateAsync({
              id,
              body: toPatchBody(
                current,
                applied.current?.revision ?? revision ?? '',
              ),
            }),
          )
        : await withReauth(() => createAsync(toCreateBody(current)));
      const result = {
        source: current,
        revision: saved.revision,
        values: toValues(saved),
      };
      applied.current = result;
      return result;
    },
    [id, withReauth, updateAsync, createAsync],
  );

  const onSave = useCallback(() => {
    void submit(persist).then((ok) => {
      if (!ok) return;
      applied.current = null;
      notify();
      if (!id) router.push(LIST_HREF);
    });
  }, [submit, persist, notify, id, router]);

  const changeTo = useCallback(
    async (next: Status) => {
      if (!id) return;
      const ok = await submit(async (current, revision) => {
        assertValid(current, next === 'PUBLISHED');
        let base = revision ?? '';
        if (dirty || applied.current) {
          base = (await persist(current, revision)).revision;
        }
        const changed = await withReauth(() =>
          statusAsync({ id, body: { status: next, revision: base } }),
        );
        return { revision: changed.revision, values: toValues(changed) };
      });
      if (!ok) return;
      applied.current = null;
      notify();
    },
    [id, submit, dirty, persist, withReauth, statusAsync, notify],
  );

  const status = template?.status;
  const onTogglePublication = useCallback(
    () => void changeTo(status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'),
    [changeTo, status],
  );
  const onArchive = useCallback(() => void changeTo('ARCHIVED'), [changeTo]);
  const openDelete = useCallback(() => setConfirmingDelete(true), []);
  const closeDelete = useCallback(() => setConfirmingDelete(false), []);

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
    allowLeave();
    router.replace(LIST_HREF);
  }, [id, removeAsync, withReauth, notify, router, allowLeave]);

  const onName = useCallback(
    (name: LocalizedValue) => setField('name', name),
    [setField],
  );
  const onSurface = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      const surface = event.target.value as Surface;
      setValues((current) => {
        const category = categories.data?.find(
          (item) => item.id === current.categoryId,
        );
        return {
          ...current,
          surface,
          categoryId: category?.surface === surface ? current.categoryId : '',
        };
      });
    },
    [setValues, categories.data],
  );
  const onCategory = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      const categoryId = event.target.value;
      setValues((current) => ({
        ...current,
        categoryId,
        materialTypeId: categoryId ? '' : current.materialTypeId,
      }));
    },
    [setValues],
  );
  const onMaterialType = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      const materialTypeId = event.target.value;
      setValues((current) => ({
        ...current,
        materialTypeId,
        categoryId: materialTypeId ? '' : current.categoryId,
      }));
    },
    [setValues],
  );

  const onLayerChange = useCallback(
    (uid: string, patch: Partial<LayerValue>) =>
      setValues((current) => ({
        ...current,
        layers: current.layers.map((layer) =>
          layer.uid === uid ? { ...layer, ...patch } : layer,
        ),
      })),
    [setValues],
  );
  const dropLayerErrors = useCallback(
    (from: number) => {
      for (const path of Object.keys(errors)) {
        const index = /^layers\.(\d+)\./.exec(path)?.[1];
        if (index !== undefined && Number(index) >= from) clearError(path);
      }
    },
    [clearError, errors],
  );
  const onLayerRemove = useCallback(
    (uid: string) => {
      dropLayerErrors(values.layers.findIndex((layer) => layer.uid === uid));
      setValues((current) => ({
        ...current,
        layers: current.layers.filter((layer) => layer.uid !== uid),
      }));
    },
    [setValues, dropLayerErrors, values.layers],
  );
  const onAddLayer = useCallback(() => {
    counter.current += 1;
    const layer = newLayer(`new-${counter.current}`);
    setValues((current) => ({
      ...current,
      layers: [...current.layers, layer],
    }));
  }, [setValues]);
  const onReorder = useCallback(
    (layers: LayerValue[]) => {
      dropLayerErrors(0);
      setField('layers', layers);
    },
    [setField, dropLayerErrors],
  );

  const targets = useMemo<TargetOptions>(() => {
    const ruleItems = rules.data?.items ?? [];
    const toOption = (item: {
      id: string;
      name: { en: string; uk: string };
    }) => ({
      value: item.id,
      label: item.name[locale],
    });
    return {
      coefficients: (coefficients.data ?? []).map((item) => ({
        value: item.key,
        label: item.name[locale],
      })),
      baseRules: ruleItems
        .filter((rule) => rule.level === 'OBJECT' && rule.baseComponent)
        .map(toOption),
      options: (options.data ?? []).map(toOption),
      conditionOptions: [
        ...(options.data ?? []),
        ...(additionalOptions.data ?? []),
      ].map(toOption),
      loading:
        coefficients.isPending ||
        rules.isPending ||
        options.isPending ||
        additionalOptions.isPending,
    };
  }, [
    coefficients.data,
    coefficients.isPending,
    rules.data,
    rules.isPending,
    options.data,
    options.isPending,
    additionalOptions.data,
    additionalOptions.isPending,
    locale,
  ]);

  const layerName = useCallback(
    (layer: LayerValue) => layer.name[locale] || t('unnamedLayer'),
    [locale, t],
  );
  const nameOf = useCallback(
    (uid: UniqueIdentifier) => {
      const layer = values.layers.find((item) => item.uid === uid);
      return layer ? layerName(layer) : '';
    },
    [values.layers, layerName],
  );
  const positionOf = useCallback(
    (uid: UniqueIdentifier) =>
      values.layers.findIndex((item) => item.uid === uid) + 1,
    [values.layers],
  );
  const total = values.layers.length;
  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) =>
        t('pickedUp', {
          name: nameOf(active.id),
          position: positionOf(active.id),
          total,
        }),
      onDragOver: ({ active, over }) =>
        over
          ? t('movedOver', {
              name: nameOf(active.id),
              position: positionOf(over.id),
              total,
            })
          : undefined,
      onDragEnd: ({ active, over }) =>
        t('dropped', {
          name: nameOf(active.id),
          position: positionOf(over ? over.id : active.id),
          total,
        }),
      onDragCancel: ({ active }) => t('cancelled', { name: nameOf(active.id) }),
    }),
    [t, nameOf, positionOf, total],
  );

  const getKey = useCallback((layer: LayerValue) => layer.uid, []);
  const dragLabel = useCallback(
    (layer: LayerValue) => t('drag', { name: layerName(layer) }),
    [t, layerName],
  );
  const moveUpLabel = useCallback(
    (layer: LayerValue) => t('moveUp', { name: layerName(layer) }),
    [t, layerName],
  );
  const moveDownLabel = useCallback(
    (layer: LayerValue) => t('moveDown', { name: layerName(layer) }),
    [t, layerName],
  );
  const renderItem = useCallback(
    (layer: LayerValue, { index }: { index: number }) => (
      <LayerRow
        layer={layer}
        index={index}
        resetKey={form.resetKey}
        errors={form.errors}
        targets={targets}
        onChange={onLayerChange}
        onRemove={onLayerRemove}
      />
    ),
    [form.resetKey, form.errors, targets, onLayerChange, onLayerRemove],
  );

  const surfaceCategories = useMemo(
    () =>
      (categories.data ?? []).filter(
        (category) =>
          category.surface === values.surface &&
          (category.status !== 'ARCHIVED' || category.id === values.categoryId),
      ),
    [categories.data, values.surface, values.categoryId],
  );
  const failure =
    form.error &&
    form.error.kind !== 'stale' &&
    (form.error.kind !== 'validation' ||
      form.error.fields.some((field) => !isRendered(field.path)))
      ? form.error
      : deleteError;
  const message = failure ? adminErrorMessage(failure) : null;
  const layersError = form.errors.layers
    ? values.layers.length === 0
      ? t('layersRequired')
      : values.layers.length > MAX_LAYERS
        ? t('layersLimit')
        : form.errors.layers
    : null;
  const time = template
    ? format.dateTime(new Date(template.updatedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
  const locked = template !== undefined;

  return (
    <div className={styles.root}>
      <div className={styles.titleRow}>
        <PageTitle>
          {template
            ? t('editTitle', {
                name: template.name[locale] || template.name.en || t('unnamed'),
              })
            : t('newTitle')}
        </PageTitle>
        {template ? (
          <StatusBadge
            status={template.status}
            label={tStatus(template.status)}
          />
        ) : null}
      </div>
      {template && time ? (
        <p className={styles.meta}>
          {template.updatedBy
            ? t('lastChanged', { time, user: template.updatedBy.login })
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
      <div className={styles.form}>
        <section className={styles.section} aria-labelledby={detailsId}>
          <SectionHeader id={detailsId} title={t('sections.details')} />
          <LocalizedField
            key={`name-${form.resetKey}`}
            label={t('name')}
            value={values.name}
            languageLabels={{
              en: tFields('languages.en'),
              uk: tFields('languages.uk'),
            }}
            requiredForPublishLabel={tFields('requiredForPublish')}
            requiredForPublish
            errors={{ en: form.errors['name.en'], uk: form.errors['name.uk'] }}
            onChange={onName}
          />
          <div className={styles.scope}>
            <Select
              label={t('surface')}
              value={values.surface}
              disabled={locked}
              onChange={onSurface}
            >
              {SURFACES.map((surface) => (
                <option key={surface} value={surface}>
                  {cuts(`surfaces.${surface}`)}
                </option>
              ))}
            </Select>
            <Select
              label={t('category')}
              placeholder={t('categoryPlaceholder')}
              value={values.categoryId}
              disabled={locked}
              loading={categories.isPending}
              loadingLabel={t('loadingOptions')}
              onChange={onCategory}
            >
              {surfaceCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name[locale]}
                </option>
              ))}
            </Select>
            <Select
              label={t('materialType')}
              placeholder={t('materialTypePlaceholder')}
              value={values.materialTypeId}
              disabled={locked}
              loading={materialTypes.isPending}
              loadingLabel={t('loadingOptions')}
              onChange={onMaterialType}
            >
              {(materialTypes.data ?? []).map((materialType) => (
                <option key={materialType.id} value={materialType.id}>
                  {materialType.name[locale]}
                </option>
              ))}
            </Select>
          </div>
          <p className={styles.meta}>
            {locked ? t('scopeLocked') : t('scopeExclusive')}
          </p>
        </section>
        <section className={styles.section} aria-labelledby={layersId}>
          <SectionHeader
            id={layersId}
            title={t('sections.layers')}
            note={t('layersNote')}
            noteAlign="start"
          />
          {values.layers.length > 0 ? (
            <SortableList
              items={values.layers}
              getKey={getKey}
              renderItem={renderItem}
              onReorder={onReorder}
              label={t('sections.layers')}
              dragLabel={dragLabel}
              moveUpLabel={moveUpLabel}
              moveDownLabel={moveDownLabel}
              announcements={announcements}
              screenReaderInstructions={t('instructions')}
              align="start"
            />
          ) : (
            <p className={styles.meta}>{t('layersEmpty')}</p>
          )}
          {layersError ? (
            <p className={styles.error} role="alert">
              {layersError}
            </p>
          ) : null}
          <div className={styles.add}>
            <Button
              kind="outline"
              disabled={values.layers.length >= MAX_LAYERS}
              onClick={onAddLayer}
            >
              {t('addLayer')}
            </Button>
          </div>
          {values.layers.length >= MAX_LAYERS ? (
            <p className={styles.hint}>{t('layersLimit')}</p>
          ) : null}
        </section>
      </div>
      <SaveBar
        dirty={dirty}
        saving={form.saving}
        onSave={onSave}
        publication={
          template
            ? {
                published: template.status === 'PUBLISHED',
                onToggle: onTogglePublication,
              }
            : undefined
        }
        onArchive={
          template && template.status !== 'ARCHIVED' ? onArchive : undefined
        }
        onDelete={template ? openDelete : undefined}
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
