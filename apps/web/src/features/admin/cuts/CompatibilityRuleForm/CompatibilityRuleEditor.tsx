'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useId, useMemo, useState } from 'react';
import {
  Banner,
  Checkbox,
  ConfirmDialog,
  LocalizedField,
  type LocalizedValue,
  NumberField,
  PageTitle,
  SectionHeader,
  Select,
  SwitchRow,
  TextField,
} from '@/components/ui';
import {
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
} from '@/features/admin/forms';
import { useAdminSession } from '@/features/admin/session';
import { useRouter } from '@/i18n/navigation';
import { useCategories, useMaterialTypes } from '@/lib/admin-api/catalog';
import {
  type AdminCompatibilityRule,
  fetchCompatibilityRule,
  useCreateCompatibilityRule,
  useDeleteCompatibilityRule,
  useLayerTemplates,
  useUpdateCompatibilityRule,
} from '@/lib/admin-api/cuts';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
  withFieldPaths,
} from '@/lib/admin-api/errors';
import { useOptions } from '@/lib/admin-api/options';
import { type Choice, ChoiceGroup } from './ChoiceGroup';
import styles from './CompatibilityRuleForm.module.css';
import {
  ATTRIBUTES,
  type Attribute,
  assertValid,
  emptyValues,
  isNumeric,
  ROOM_TYPES,
  type RuleValues,
  SEVERITIES,
  type Severity,
  SURFACES,
  type Surface,
  toCreateBody,
  toPatchBody,
  toValuePath,
  toValues,
} from './rule-values';

const LIST_HREF = '/admin/cuts/compatibility-rules';
const RENDERED = new Set([
  'key',
  'max',
  ...(['title', 'text', 'suggestion', 'tagOk', 'tagBad'] as const).flatMap(
    (field) => [`${field}.en`, `${field}.uk`],
  ),
]);

type CompatibilityRuleEditorProps = { rule?: AdminCompatibilityRule };

const isKeyTaken = (error: AdminError | null) =>
  error?.kind === 'other' && error.code === 'KEY_TAKEN';

export function CompatibilityRuleEditor({
  rule,
}: CompatibilityRuleEditorProps) {
  const t = useTranslations('AdminCuts.compatibility.form');
  const cuts = useTranslations('AdminCuts');
  const tFields = useTranslations('Admin.fields');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();
  const router = useRouter();
  const detailsId = useId();
  const conditionId = useId();
  const requiresId = useId();
  const textsId = useId();
  const notify = useSaveToast();
  const create = useCreateCompatibilityRule();
  const update = useUpdateCompatibilityRule();
  const remove = useDeleteCompatibilityRule();
  const { withReauth } = useAdminSession();
  const categories = useCategories();
  const materialTypes = useMaterialTypes();
  const options = useOptions('ENGINEERING');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<AdminError | null>(null);
  const [takenKey, setTakenKey] = useState<string | null>(null);

  const id = rule?.id;

  const fetchLatest = useCallback(async () => {
    if (!id) throw new Error('missing');
    const latest = await fetchCompatibilityRule(id);
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [id]);

  const initial = useMemo(() => (rule ? toValues(rule) : emptyValues), [rule]);
  const form = useAdminForm<RuleValues>({
    initial,
    revision: rule?.revision ?? null,
    fetchLatest,
  });
  const { dialog, allowLeave } = useLeaveGuard(form.dirty, {
    fallbackHref: LIST_HREF,
  });
  const { values, dirty, setField, setValues, submit } = form;
  const templates = useLayerTemplates(values.surface);
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: removeAsync } = remove;

  const persist = useCallback(
    async (current: RuleValues, revision: string | null) => {
      assertValid(current);
      try {
        const saved = id
          ? await withReauth(() =>
              updateAsync({ id, body: toPatchBody(current, revision ?? '') }),
            )
          : await withReauth(() => createAsync(toCreateBody(current)));
        return { revision: saved.revision, values: toValues(saved) };
      } catch (failure) {
        if (isKeyTaken(toAdminError(failure))) {
          setTakenKey(current.key.trim());
        }
        throw failure;
      }
    },
    [id, withReauth, updateAsync, createAsync],
  );

  const onSave = useCallback(() => {
    void submit(withFieldPaths(persist, toValuePath)).then((ok) => {
      if (!ok) return;
      notify();
      if (!id) router.push(LIST_HREF);
    });
  }, [submit, persist, notify, id, router]);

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

  const onKey = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('key', event.target.value),
    [setField],
  );
  const onSeverity = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('severity', event.target.value as Severity),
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
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('categoryId', event.target.value),
    [setField],
  );
  const onMaterialType = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('materialTypeId', event.target.value),
    [setField],
  );
  const onEnabled = useCallback(
    (enabled: boolean) => setField('enabled', enabled),
    [setField],
  );
  const onHeatedFloor = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('heatedFloor', event.target.checked),
    [setField],
  );
  const onRoomTypes = useCallback(
    (next: string[]) => setField('roomTypeCodes', next),
    [setField],
  );
  const onOptions = useCallback(
    (next: string[]) => setField('optionIds', next),
    [setField],
  );
  const onLayerKeys = useCallback(
    (next: string[]) => setField('layerKeys', next),
    [setField],
  );
  const onSurfaceLayerKeys = useCallback(
    (next: string[]) => setField('surfaceLayerKeys', next),
    [setField],
  );
  const onAttribute = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setValues((current) => ({
        ...current,
        attribute: event.target.value as Attribute,
        equals: 'true',
        max: '',
      })),
    [setValues],
  );
  const onEquals = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('equals', event.target.value as 'true' | 'false'),
    [setField],
  );
  const onMax = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('max', event.target.value),
    [setField],
  );
  const onTitle = useCallback(
    (title: LocalizedValue) => setField('title', title),
    [setField],
  );
  const onText = useCallback(
    (text: LocalizedValue) => setField('text', text),
    [setField],
  );
  const onSuggestion = useCallback(
    (suggestion: LocalizedValue) => setField('suggestion', suggestion),
    [setField],
  );
  const onTagOk = useCallback(
    (tag: LocalizedValue) => setField('tagOk', tag),
    [setField],
  );
  const onTagBad = useCallback(
    (tag: LocalizedValue) => setField('tagBad', tag),
    [setField],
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
  const roomTypeChoices = useMemo<Choice[]>(
    () =>
      ROOM_TYPES.map((code) => ({
        value: code,
        label: cuts(`roomTypes.${code}`),
      })),
    [cuts],
  );
  const optionChoices = useMemo<Choice[]>(
    () =>
      (options.data ?? []).map((option) => ({
        value: option.id,
        label: option.name[locale],
      })),
    [options.data, locale],
  );
  const layerChoices = useMemo<Choice[]>(() => {
    const names = new Map<string, string>();
    for (const template of templates.data ?? []) {
      for (const layer of template.layers) {
        if (!names.has(layer.key)) names.set(layer.key, layer.name[locale]);
      }
    }
    const counts = new Map<string, number>();
    for (const name of names.values()) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...names].map(([key, name]) => ({
      value: key,
      label:
        !name || name === key
          ? key
          : (counts.get(name) ?? 0) > 1
            ? `${name} (${key})`
            : name,
    }));
  }, [templates.data, locale]);

  const languageLabels = {
    en: tFields('languages.en'),
    uk: tFields('languages.uk'),
  };
  const textErrors = (
    field: 'title' | 'text' | 'suggestion' | 'tagOk' | 'tagBad',
  ) => ({
    en: form.errors[`${field}.en`],
    uk: form.errors[`${field}.uk`],
  });

  const keyTaken = takenKey !== null && values.key.trim() === takenKey;
  const failure =
    form.error &&
    form.error.kind !== 'stale' &&
    !isKeyTaken(form.error) &&
    (form.error.kind !== 'validation' ||
      form.error.fields.some((field) => !RENDERED.has(field.path)))
      ? form.error
      : deleteError;
  const message = failure ? adminErrorMessage(failure) : null;
  const time = rule
    ? format.dateTime(new Date(rule.updatedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
  const numeric = isNumeric(values.attribute);

  return (
    <div className={styles.root}>
      <PageTitle>
        {rule
          ? t('editTitle', { name: rule.message[locale].title || rule.key })
          : t('newTitle')}
      </PageTitle>
      {rule && time ? (
        <p className={styles.meta}>
          {rule.updatedBy
            ? t('lastChanged', { time, user: rule.updatedBy.login })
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
          <div className={styles.fields}>
            <TextField
              label={t('key')}
              hint={t('keyHint')}
              value={values.key}
              error={
                form.errors.key ??
                (keyTaken ? tRoot('Errors.KEY_TAKEN') : undefined)
              }
              autoComplete="off"
              onChange={onKey}
            />
            <Select
              label={t('severity')}
              value={values.severity}
              onChange={onSeverity}
            >
              {SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>
                  {cuts(`severities.${severity}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className={styles.fields}>
            <Select
              label={t('surface')}
              value={values.surface}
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
          <SwitchRow
            title={t('enabled')}
            description={t('enabledHint')}
            checked={values.enabled}
            onCheckedChange={onEnabled}
          />
        </section>
        <section className={styles.section} aria-labelledby={conditionId}>
          <SectionHeader
            id={conditionId}
            title={t('sections.condition')}
            note={t('conditionNote')}
            noteAlign="start"
          />
          <Checkbox
            label={t('heatedFloor')}
            checked={values.heatedFloor}
            onChange={onHeatedFloor}
          />
          <ChoiceGroup
            legend={t('roomTypes')}
            choices={roomTypeChoices}
            selected={values.roomTypeCodes}
            onChange={onRoomTypes}
          />
          <ChoiceGroup
            legend={t('options')}
            hint={t('optionsHint')}
            choices={optionChoices}
            selected={values.optionIds}
            loading={options.isPending}
            onChange={onOptions}
          />
          <ChoiceGroup
            legend={t('layerKeys')}
            hint={t('layerKeysHint')}
            choices={layerChoices}
            selected={values.layerKeys}
            loading={templates.isPending}
            onChange={onLayerKeys}
          />
          <ChoiceGroup
            legend={t('surfaceLayerKeys')}
            hint={t('surfaceLayerKeysHint')}
            choices={layerChoices}
            selected={values.surfaceLayerKeys}
            loading={templates.isPending}
            onChange={onSurfaceLayerKeys}
          />
        </section>
        <section className={styles.section} aria-labelledby={requiresId}>
          <SectionHeader id={requiresId} title={t('sections.requires')} />
          <div className={styles.fields}>
            <Select
              label={t('attribute')}
              value={values.attribute}
              onChange={onAttribute}
            >
              {ATTRIBUTES.map((attribute) => (
                <option key={attribute} value={attribute}>
                  {t(`attributes.${attribute}`)}
                </option>
              ))}
            </Select>
            {numeric ? (
              <NumberField
                label={t('maxWeight')}
                unit={t('maxWeightUnit')}
                min={0}
                step="any"
                value={values.max}
                error={form.errors.max}
                onChange={onMax}
              />
            ) : (
              <Select
                label={t('equals')}
                value={values.equals}
                onChange={onEquals}
              >
                <option value="true">{t('equalsYes')}</option>
                <option value="false">{t('equalsNo')}</option>
              </Select>
            )}
          </div>
        </section>
        <section className={styles.section} aria-labelledby={textsId}>
          <SectionHeader id={textsId} title={t('sections.texts')} />
          <LocalizedField
            key={`title-${form.resetKey}`}
            label={t('messageTitle')}
            value={values.title}
            languageLabels={languageLabels}
            requiredForPublishLabel={tFields('requiredForPublish')}
            errors={textErrors('title')}
            onChange={onTitle}
          />
          <LocalizedField
            key={`text-${form.resetKey}`}
            label={t('messageText')}
            value={values.text}
            languageLabels={languageLabels}
            requiredForPublishLabel={tFields('requiredForPublish')}
            errors={textErrors('text')}
            multiline
            onChange={onText}
          />
          <LocalizedField
            key={`suggestion-${form.resetKey}`}
            label={t('messageSuggestion')}
            value={values.suggestion}
            languageLabels={languageLabels}
            requiredForPublishLabel={tFields('requiredForPublish')}
            errors={textErrors('suggestion')}
            multiline
            onChange={onSuggestion}
          />
          <LocalizedField
            key={`tag-ok-${form.resetKey}`}
            label={t('tagOk')}
            value={values.tagOk}
            languageLabels={languageLabels}
            requiredForPublishLabel={tFields('requiredForPublish')}
            errors={textErrors('tagOk')}
            onChange={onTagOk}
          />
          <LocalizedField
            key={`tag-bad-${form.resetKey}`}
            label={t('tagBad')}
            value={values.tagBad}
            languageLabels={languageLabels}
            requiredForPublishLabel={tFields('requiredForPublish')}
            errors={textErrors('tagBad')}
            onChange={onTagBad}
          />
        </section>
      </div>
      <SaveBar
        dirty={dirty}
        saving={form.saving}
        onSave={onSave}
        onDelete={rule ? openDelete : undefined}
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
