'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useRef, useState } from 'react';
import {
  Banner,
  Button,
  ConfirmDialog,
  Link,
  LocalizedField,
  Modal,
  NumberField,
  PageTitle,
  SectionHeader,
  Select,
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
import {
  type AdminCoefficient,
  fetchCoefficients,
  useCreateCoefficient,
  useDeleteCoefficient,
  useUpdateCoefficient,
} from '@/lib/admin-api/coefficients';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import styles from './CoefficientForm.module.css';
import {
  type CoefficientValues,
  emptyValues,
  GROUPS,
  toValues,
  validate,
} from './coefficient-values';

const LIST_HREF = '/admin/pricing/coefficients';

type Language = 'en' | 'uk';
type Localized = Record<Language, string>;

type Usage = {
  rules: { id: string; name: Localized }[];
  options: { id: string; name: Localized }[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isLocalized = (value: unknown): value is Localized =>
  isRecord(value) &&
  typeof value.en === 'string' &&
  typeof value.uk === 'string';

function readList(list: unknown, idKey: string, nameKey: string) {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) =>
    isRecord(item) &&
    typeof item[idKey] === 'string' &&
    isLocalized(item[nameKey])
      ? [{ id: item[idKey], name: item[nameKey] }]
      : [],
  );
}

const usageOf = (coefficient: AdminCoefficient): Usage => ({
  rules: coefficient.usedBy.map((rule) => ({
    id: rule.ruleId,
    name: rule.ruleName,
  })),
  options: coefficient.usedByOptions.map((option) => ({
    id: option.optionId,
    name: option.optionName,
  })),
});

function readInUse(error: AdminError): Usage | null {
  if (error.kind !== 'inUse') return null;
  return {
    rules: readList(error.params.rules, 'ruleId', 'ruleName'),
    options: readList(error.params.options, 'optionId', 'optionName'),
  };
}

const ruleHref = (id: string) => `/admin/pricing/rules/${id}`;

export type CoefficientEditorProps = {
  coefficient?: AdminCoefficient;
  onDeleting?: (deleting: boolean) => void;
};

export function CoefficientEditor({
  coefficient,
  onDeleting,
}: CoefficientEditorProps) {
  const t = useTranslations('AdminCoefficients');
  const tFields = useTranslations('Admin.fields');
  const tRoot = useTranslations();
  const locale = useLocale() as Language;
  const format = useFormatter();
  const router = useRouter();
  const notify = useSaveToast();
  const { withReauth } = useAdminSession();
  const create = useCreateCoefficient();
  const update = useUpdateCoefficient();
  const remove = useDeleteCoefficient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [blocked, setBlocked] = useState<Usage | null>(null);
  const [deleteError, setDeleteError] = useState<AdminError | null>(null);
  const initialKey = useRef(coefficient?.key ?? '');

  const id = coefficient?.id;
  const usage = coefficient ? usageOf(coefficient) : null;
  const used = usage !== null && usage.rules.length + usage.options.length > 0;

  const fetchLatest = useCallback(async () => {
    const items = await fetchCoefficients();
    const latest = items.find((item) => item.id === id);
    if (!latest) throw new Error('missing');
    initialKey.current = latest.key;
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [id]);

  const form = useAdminForm<CoefficientValues>({
    initial: coefficient ? toValues(coefficient) : emptyValues,
    revision: coefficient?.revision ?? null,
    fetchLatest,
  });
  const { dialog, allowLeave } = useLeaveGuard(form.dirty, {
    fallbackHref: LIST_HREF,
  });
  const { values, dirty, setField, submit } = form;
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: removeAsync } = remove;

  const persist = useCallback(
    async (current: CoefficientValues, revision: string | null) => {
      const keyChanged = id !== undefined && current.key !== initialKey.current;
      const value = validate(current, id === undefined || keyChanged);
      const body = {
        name: current.name,
        value,
        unit: current.unit,
        group: current.group,
      };
      if (!id) {
        const created = await withReauth(() =>
          createAsync({ ...body, key: current.key }),
        );
        return { revision: created.revision, values: toValues(created) };
      }
      const updated = await withReauth(() =>
        updateAsync({
          id,
          body: {
            ...body,
            ...(keyChanged ? { key: current.key } : {}),
            revision: revision ?? '',
          },
        }),
      ).catch((failure: unknown) => {
        const dependencies = readInUse(toAdminError(failure));
        if (dependencies) setBlocked(dependencies);
        throw failure;
      });
      initialKey.current = updated.key;
      return { revision: updated.revision, values: toValues(updated) };
    },
    [id, withReauth, createAsync, updateAsync],
  );

  const onSave = useCallback(async () => {
    const ok = await submit(persist);
    if (!ok) return;
    notify({ affectsCost: true });
    if (!id) router.push(LIST_HREF);
  }, [submit, persist, notify, id, router]);

  const openDelete = useCallback(() => {
    if (used && usage) setBlocked(usage);
    else setConfirmingDelete(true);
  }, [used, usage]);
  const closeDelete = useCallback(() => setConfirmingDelete(false), []);
  const closeBlocked = useCallback(() => setBlocked(null), []);

  const onDelete = useCallback(async () => {
    if (!id) return;
    setConfirmingDelete(false);
    setDeleteError(null);
    onDeleting?.(true);
    try {
      await withReauth(() => removeAsync(id));
    } catch (failure) {
      onDeleting?.(false);
      const error = toAdminError(failure);
      const dependencies = readInUse(error);
      if (dependencies) setBlocked(dependencies);
      else setDeleteError(error);
      return;
    }
    notify({ affectsCost: true });
    allowLeave();
    router.replace(LIST_HREF);
  }, [id, withReauth, removeAsync, notify, router, allowLeave, onDeleting]);

  const onKeyChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('key', event.target.value),
    [setField],
  );
  const onNameChange = useCallback(
    (name: CoefficientValues['name']) => setField('name', name),
    [setField],
  );
  const onUnitChange = useCallback(
    (unit: CoefficientValues['unit']) => setField('unit', unit),
    [setField],
  );
  const onValueChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('value', event.target.value),
    [setField],
  );
  const onGroupChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('group', event.target.value as CoefficientValues['group']),
    [setField],
  );

  const failure =
    form.error && form.error.kind !== 'stale' && form.error.kind !== 'inUse'
      ? form.error
      : deleteError;
  const message = failure ? adminErrorMessage(failure) : null;

  const time = coefficient
    ? format.dateTime(new Date(coefficient.updatedAt), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className={styles.root}>
      <div className={styles.titleRow}>
        <PageTitle>
          {coefficient
            ? t('editTitle', { name: coefficient.name[locale] })
            : t('newTitle')}
        </PageTitle>
      </div>
      {coefficient && time ? (
        <p className={styles.meta}>
          {coefficient.updatedBy
            ? t('form.lastChanged', {
                time,
                user: coefficient.updatedBy.login,
              })
            : t('form.lastChangedAnon', { time })}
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
        <TextField
          label={t('form.key')}
          hint={used ? t('form.keyLocked') : t('form.keyHint')}
          error={form.errors.key}
          readOnly={used}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={values.key}
          onChange={onKeyChange}
        />
        <LocalizedField
          key={`name-${form.resetKey}`}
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
        <NumberField
          label={t('form.value')}
          error={form.errors.value}
          min={0}
          step="any"
          value={values.value}
          onChange={onValueChange}
        />
        <LocalizedField
          key={`unit-${form.resetKey}`}
          label={t('form.unit')}
          value={values.unit}
          onChange={onUnitChange}
          languageLabels={{
            en: tFields('languages.en'),
            uk: tFields('languages.uk'),
          }}
          requiredForPublishLabel={tFields('requiredForPublish')}
          errors={{ en: form.errors['unit.en'], uk: form.errors['unit.uk'] }}
        />
        <Select
          label={t('form.group')}
          value={values.group}
          onChange={onGroupChange}
        >
          {GROUPS.map((group) => (
            <option key={group} value={group}>
              {t(`groups.${group}`)}
            </option>
          ))}
        </Select>
      </div>
      {usage ? (
        <section className={styles.usage}>
          <SectionHeader title={t('usedIn.title')} />
          {used ? (
            <>
              {usage.rules.length > 0 ? (
                <div>
                  <p>{t('usedIn.rules')}</p>
                  <ul className={styles.dependencies}>
                    {usage.rules.map((rule) => (
                      <li key={rule.id}>
                        <Link href={ruleHref(rule.id)}>
                          {rule.name[locale]}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {usage.options.length > 0 ? (
                <div>
                  <p>{t('usedIn.options')}</p>
                  <ul className={styles.dependencies}>
                    {usage.options.map((option) => (
                      <li key={option.id}>{option.name[locale]}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <p>{t('usedIn.none')}</p>
          )}
        </section>
      ) : null}
      <SaveBar
        dirty={dirty}
        saving={form.saving}
        onSave={onSave}
        onDelete={coefficient ? openDelete : undefined}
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
      <Modal
        open={blocked !== null}
        onClose={closeBlocked}
        title={t('inUse.title')}
        closeLabel={t('inUse.close')}
      >
        {blocked ? (
          <div className={styles.usage}>
            <p>{t('inUse.intro')}</p>
            <ul className={styles.dependencies}>
              {blocked.rules.map((rule) => (
                <li key={rule.id}>
                  {t('inUse.rule', { name: rule.name[locale] })}
                </li>
              ))}
              {blocked.options.map((option) => (
                <li key={option.id}>
                  {t('inUse.option', { name: option.name[locale] })}
                </li>
              ))}
            </ul>
            <Button kind="outline" onClick={closeBlocked}>
              {t('inUse.understood')}
            </Button>
          </div>
        ) : null}
      </Modal>
      {dialog}
    </div>
  );
}
