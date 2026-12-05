'use client';

import type { RuleLevel } from '@roomwise/calc-engine';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Banner,
  Checkbox,
  ConfirmDialog,
  LocalizedField,
  PageTitle,
  SectionHeader,
  Select,
} from '@/components/ui';
import {
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
} from '@/features/admin/forms';
import { defaultTemplate, RuleBuilder } from '@/features/admin/pricing/builder';
import {
  RulePreview,
  useFormulaCheck,
  usePreviewSample,
} from '@/features/admin/pricing/formula';
import { ReadableFormula } from '@/features/admin/pricing/readable';
import {
  type RuleTemplate,
  validateTemplate,
} from '@/features/admin/pricing/templates';
import { useAdminSession } from '@/features/admin/session';
import { useRouter } from '@/i18n/navigation';
import { useCategories, useMaterialTypes } from '@/lib/admin-api/catalog';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import {
  type AdminRule,
  fetchRules,
  useCreateRule,
  useDeleteRule,
  useUpdateRule,
} from '@/lib/admin-api/rules';
import styles from './RuleForm.module.css';
import {
  emptyRuleValues,
  formulasOf,
  needsCategory,
  RULE_LEVELS,
  RULE_SURFACES,
  type RuleValues,
  toCreateBody,
  toRuleValues,
  toUpdateBody,
} from './rule-values';

const LIST_HREF = '/admin/pricing/rules';

export type RuleEditorProps = {
  rule?: AdminRule;
  onDeleting?: (deleting: boolean) => void;
};

export function RuleEditor({ rule, onDeleting }: RuleEditorProps) {
  const t = useTranslations('AdminRules');
  const tFields = useTranslations('Admin.fields');
  const tFormula = useTranslations('AdminFormula');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();
  const router = useRouter();
  const notify = useSaveToast();
  const { withReauth } = useAdminSession();
  const create = useCreateRule();
  const update = useUpdateRule();
  const remove = useDeleteRule();
  const categories = useCategories();
  const materialTypes = useMaterialTypes();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [sideError, setSideError] = useState<AdminError | null>(null);

  const id = rule?.id;

  const fetchLatest = useCallback(async () => {
    const latest = (await fetchRules()).items.find((item) => item.id === id);
    if (!latest) throw new Error('missing');
    return {
      values: toRuleValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [id]);

  const form = useAdminForm<RuleValues>({
    initial: rule ? toRuleValues(rule) : emptyRuleValues,
    revision: rule?.revision ?? null,
    fetchLatest,
  });
  const { dialog, allowLeave } = useLeaveGuard(form.dirty, {
    fallbackHref: LIST_HREF,
  });
  const { values, dirty, setField, setValues, submit } = form;
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: removeAsync } = remove;

  const {
    sample,
    update: updateSample,
    reset: resetSample,
  } = usePreviewSample();
  const { level, template, formulas: storedFormulas } = values;
  const formulas = useMemo(
    () =>
      formulasOf({ level, template, formulas: storedFormulas } as RuleValues),
    [level, template, storedFormulas],
  );
  const check = useFormulaCheck({ level, values: formulas, sample });
  const { checkOnServer, applyServerErrors } = check;
  const ready = check.coefficientsStatus === 'ready';
  const problems = useMemo(
    () =>
      template && ready
        ? validateTemplate(
            level,
            template,
            check.coefficients.map((coefficient) => coefficient.key),
          )
        : [],
    [level, template, ready, check.coefficients],
  );
  const formError = form.error;

  useEffect(() => {
    if (formError?.kind === 'formula') applyServerErrors(formError.errors);
  }, [formError, applyServerErrors]);

  const persist = useCallback(
    async (current: RuleValues, revision: string | null) => {
      if (!id) {
        const created = await withReauth(() =>
          createAsync(toCreateBody(current)),
        );
        return { revision: created.revision, values: toRuleValues(created) };
      }
      const updated = await withReauth(() =>
        updateAsync({ id, body: toUpdateBody(current, revision ?? '') }),
      );
      return { revision: updated.revision, values: toRuleValues(updated) };
    },
    [id, withReauth, createAsync, updateAsync],
  );

  const onSave = useCallback(async () => {
    setSideError(null);
    try {
      if (!(await withReauth(() => checkOnServer()))) return;
    } catch (failure) {
      setSideError(toAdminError(failure));
      return;
    }
    const ok = await submit(persist);
    if (!ok) return;
    notify({ affectsCost: true });
    if (!id) router.push(LIST_HREF);
  }, [checkOnServer, withReauth, submit, persist, notify, id, router]);

  const openDelete = useCallback(() => setConfirmingDelete(true), []);
  const closeDelete = useCallback(() => setConfirmingDelete(false), []);

  const onDelete = useCallback(async () => {
    if (!id) return;
    setConfirmingDelete(false);
    setSideError(null);
    onDeleting?.(true);
    try {
      await withReauth(() => removeAsync(id));
    } catch (failure) {
      onDeleting?.(false);
      setSideError(toAdminError(failure));
      return;
    }
    notify({ affectsCost: true });
    allowLeave();
    router.replace(LIST_HREF);
  }, [id, withReauth, removeAsync, notify, router, allowLeave, onDeleting]);

  const onLevelChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setValues((current) => ({
        ...current,
        level: event.target.value as RuleLevel,
        baseComponent: false,
        template: defaultTemplate(event.target.value as RuleLevel),
      })),
    [setValues],
  );
  const onCategoryChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('categoryId', event.target.value),
    [setField],
  );
  const onMaterialTypeChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('materialTypeId', event.target.value),
    [setField],
  );
  const onSurfaceChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('surface', event.target.value as RuleValues['surface']),
    [setField],
  );
  const onBaseChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('baseComponent', event.target.checked),
    [setField],
  );
  const onNameChange = useCallback(
    (name: RuleValues['name']) => setField('name', name),
    [setField],
  );
  const onTemplateChange = useCallback(
    (next: RuleTemplate) => setField('template', next),
    [setField],
  );

  const failure =
    form.error && form.error.kind !== 'stale' ? form.error : sideError;
  const message = failure ? adminErrorMessage(failure) : null;
  const editing = rule !== undefined;
  const time = rule
    ? format.dateTime(new Date(rule.updatedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
  const pickedCategory = values.categoryId;
  const pickedMaterial = values.materialTypeId;

  return (
    <div className={styles.root}>
      <PageTitle>
        {rule ? t('editTitle', { name: rule.name[locale] }) : t('newTitle')}
      </PageTitle>
      {rule && time ? (
        <p className={styles.meta}>
          {rule.updatedBy
            ? t('form.lastChanged', { time, user: rule.updatedBy.login })
            : t('form.lastChangedAnon', { time })}
        </p>
      ) : null}
      {rule?.orphaned ? (
        <Banner variant="warning" title={t('orphan.title')}>
          {t('orphan.text')}
        </Banner>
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
      ) : check.serverRejected ? (
        <Banner variant="error">{tFormula('serverRejected')}</Banner>
      ) : null}
      <div className={styles.form}>
        <Select
          label={t('form.level')}
          value={values.level}
          disabled={editing}
          onChange={onLevelChange}
        >
          {RULE_LEVELS.map((level) => (
            <option key={level} value={level}>
              {t(`levels.${level}`)}
            </option>
          ))}
        </Select>
        {needsCategory(values.level) ? (
          <Select
            label={t('form.category')}
            placeholder={t('form.categoryPlaceholder')}
            value={pickedCategory}
            disabled={editing}
            error={form.errors.categoryId}
            onChange={onCategoryChange}
          >
            {(categories.data ?? [])
              .filter(
                (category) =>
                  category.status !== 'ARCHIVED' ||
                  category.id === pickedCategory,
              )
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name[locale]}
                </option>
              ))}
          </Select>
        ) : null}
        {values.level === 'MATERIAL_TYPE' ? (
          <Select
            label={t('form.materialType')}
            placeholder={t('form.materialTypePlaceholder')}
            value={pickedMaterial}
            disabled={editing}
            error={form.errors.materialTypeId}
            onChange={onMaterialTypeChange}
          >
            {(materialTypes.data ?? [])
              .filter(
                (type) =>
                  type.status !== 'ARCHIVED' || type.id === pickedMaterial,
              )
              .map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name[locale]}
                </option>
              ))}
          </Select>
        ) : null}
        {values.level === 'SURFACE' ? (
          <Select
            label={t('form.surface')}
            placeholder={t('form.surfacePlaceholder')}
            value={values.surface}
            disabled={editing}
            error={form.errors.surface}
            onChange={onSurfaceChange}
          >
            {RULE_SURFACES.map((surface) => (
              <option key={surface} value={surface}>
                {t(`surfaces.${surface}`)}
              </option>
            ))}
          </Select>
        ) : null}
        {values.level === 'OBJECT' ? (
          <Checkbox
            label={t('form.baseComponent')}
            checked={values.baseComponent}
            onChange={onBaseChange}
          />
        ) : null}
        <LocalizedField
          key={form.resetKey}
          label={t('form.name')}
          value={values.name}
          onChange={onNameChange}
          languageLabels={{
            en: tFields('languages.en'),
            uk: tFields('languages.uk'),
          }}
          requiredForPublishLabel={tFields('requiredForPublish')}
          errors={{ en: form.errors['name.en'], uk: form.errors['name.uk'] }}
        />
      </div>
      <div className={styles.workspace}>
        <div className={styles.main}>
          <SectionHeader
            title={t('form.calculation')}
            note={t(`levelHints.${values.level}`)}
            noteAlign="start"
          />
          {template ? (
            <RuleBuilder
              level={level}
              template={template}
              problems={problems}
              check={check}
              onChange={onTemplateChange}
            />
          ) : (
            <>
              <Banner variant="info" title={t('builder.readOnly.title')}>
                {t('builder.readOnly.text')}
              </Banner>
              <dl className={styles.readOnly}>
                {check.kinds.map((kind) =>
                  formulas[kind].trim() === '' ? null : (
                    <div key={kind} className={styles.readOnlyItem}>
                      <dt className={styles.readOnlyTerm}>
                        {t(`builder.summary.${kind}`)}
                      </dt>
                      <dd className={styles.readOnlyValue}>
                        <ReadableFormula
                          source={formulas[kind]}
                          coefficients={check.coefficients}
                        />
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            </>
          )}
        </div>
        <aside className={styles.side}>
          <RulePreview
            level={values.level}
            check={check}
            sample={sample}
            onSampleChange={updateSample}
            onReset={resetSample}
          />
        </aside>
      </div>
      <SaveBar
        dirty={dirty}
        saving={form.saving || check.checking}
        saveDisabled={!check.canSave || problems.length > 0}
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
