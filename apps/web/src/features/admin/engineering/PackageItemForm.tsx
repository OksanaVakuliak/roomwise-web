'use client';

import { useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Banner,
  Checkbox,
  LocalizedField,
  type LocalizedValue,
  MoneyField,
  Select,
} from '@/components/ui';
import {
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
} from '@/features/admin/forms';
import {
  type StagedProgress,
  saveInStages,
} from '@/features/admin/forms/staged-save';
import { useAdminSession } from '@/features/admin/session';
import {
  type AdminPackageItem,
  type CreatePackageItemBody,
  fetchPackageItems,
  useChangePackageItemStatus,
  useCreatePackageItem,
  useUpdatePackageItem,
} from '@/lib/admin-api/engineering';
import { adminErrorMessage } from '@/lib/admin-api/errors';
import { ApiRequestError } from '@/lib/api/request-error';
import styles from './PackageItems.module.css';

type Status = AdminPackageItem['status'];
type Unit = NonNullable<AdminPackageItem['unit']>;

type Values = {
  name: LocalizedValue;
  description: LocalizedValue;
  includedInBase: boolean;
  priceCents: number | null;
  unit: Unit;
  status: Status;
};

const UNITS: readonly Unit[] = ['PIECE', 'ROOM_SQM', 'ROOM', 'PROJECT'];
const STATUSES: readonly Status[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

const renderedFields = (values: Values) => [
  'name.en',
  'name.uk',
  'description.en',
  'description.uk',
  'includedInBase',
  'status',
  ...(values.includedInBase ? [] : ['priceCents', 'unit']),
];

const EMPTY: Values = {
  name: { en: '', uk: '' },
  description: { en: '', uk: '' },
  includedInBase: false,
  priceCents: null,
  unit: 'PIECE',
  status: 'DRAFT',
};

const toValues = (item: AdminPackageItem): Values => ({
  name: { en: item.name.en, uk: item.name.uk },
  description: { en: item.description.en, uk: item.description.uk },
  includedInBase: item.includedInBase,
  priceCents: item.priceCents,
  unit: item.unit ?? 'PIECE',
  status: item.status,
});

const comparableValues = (values: Values): Values =>
  values.includedInBase
    ? { ...values, priceCents: null, unit: EMPTY.unit }
    : values;

const pricing = (values: Values) =>
  values.includedInBase
    ? {}
    : { priceCents: values.priceCents ?? undefined, unit: values.unit };

const costChanged = (values: Values, baseline: Values) =>
  values.includedInBase !== baseline.includedInBase ||
  values.status !== baseline.status ||
  (!values.includedInBase &&
    (values.priceCents !== baseline.priceCents ||
      values.unit !== baseline.unit));

type Applied = StagedProgress<Values>;

type PackageItemFormProps = {
  item: AdminPackageItem | null;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function PackageItemForm({
  item,
  onSaved,
  onDirtyChange,
}: PackageItemFormProps) {
  const t = useTranslations('AdminEngineering');
  const tStatus = useTranslations('Admin.status');
  const tFields = useTranslations('Admin.fields');
  const tRoot = useTranslations();
  const { withReauth } = useAdminSession();
  const create = useCreatePackageItem();
  const update = useUpdatePackageItem();
  const changeStatus = useChangePackageItemStatus();
  const notify = useSaveToast();
  const [priceValid, setPriceValid] = useState(true);
  const [priceResetKey, setPriceResetKey] = useState(0);
  const applied = useRef<Applied | null>(null);
  const costSaved = useRef(false);
  const costSavedBeforeConflict = useRef(false);
  const itemId = item?.id;

  const fetchLatest = useCallback(async () => {
    applied.current = null;
    costSavedBeforeConflict.current = costSaved.current;
    costSaved.current = false;
    const latest = (await fetchPackageItems()).find(
      (candidate) => candidate.id === itemId,
    );
    if (!latest) {
      throw new ApiRequestError(404, { error: { code: 'NOT_FOUND' } });
    }
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [itemId]);

  const initial = useMemo(() => (item ? toValues(item) : EMPTY), [item]);
  const form = useAdminForm<Values>({
    initial,
    revision: item?.revision ?? null,
    fetchLatest,
    comparable: comparableValues,
  });
  const { dialog } = useLeaveGuard(form.dirty);
  const { adoptSaved, conflict, conflictRevealed, dirty, setField, submit } =
    form;
  const { resetKey } = form;

  useEffect(() => {
    if (resetKey > 0) {
      applied.current = null;
      costSaved.current = false;
    }
  }, [resetKey]);

  const serverValues = useCallback(
    () =>
      applied.current?.server ??
      (conflictRevealed && conflict ? conflict.values : form.initial),
    [conflictRevealed, conflict, form.initial],
  );
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: statusAsync } = changeStatus;

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const save = useCallback(
    async (values: Values, revision: string | null) => {
      if (
        !values.includedInBase &&
        (values.priceCents === null || values.priceCents <= 0 || !priceValid)
      ) {
        throw new ApiRequestError(400, {
          error: {
            code: 'VALIDATION_FAILED',
            fields: [{ path: 'priceCents', code: 'PRICE_REQUIRED' }],
          },
        });
      }
      const common = {
        name: values.name,
        description: values.description,
        includedInBase: values.includedInBase,
        ...pricing(values),
      };
      const saved = await withReauth(async () => {
        if (!item) return createAsync(common as CreatePackageItemBody);
        const prior = applied.current;
        const server0 = serverValues();
        const result = await saveInStages<Values, AdminPackageItem>({
          current: values,
          server: server0,
          revision: prior?.revision ?? revision ?? item.revision,
          forcePatch: !prior && conflictRevealed,
          patch: (base) =>
            updateAsync({ id: item.id, body: { ...common, revision: base } }),
          changeStatus: (base) =>
            statusAsync({
              id: item.id,
              body: { status: values.status, revision: base },
            }),
          comparable: comparableValues,
          onStep: (progress) => {
            if (
              costChanged(progress.server, applied.current?.server ?? server0)
            ) {
              costSaved.current = true;
            }
            applied.current = progress;
            adoptSaved(progress.server, progress.revision);
          },
        });
        applied.current = null;
        return result.saved
          ? { revision: result.saved.revision, values: toValues(result.saved) }
          : { revision: result.revision, values };
      });
      return saved;
    },
    [
      item,
      priceValid,
      serverValues,
      conflictRevealed,
      withReauth,
      createAsync,
      updateAsync,
      statusAsync,
      adoptSaved,
    ],
  );

  const onSave = useCallback(() => {
    costSavedBeforeConflict.current = false;
    void submit(save).then((ok) => {
      if (!ok) {
        if (costSavedBeforeConflict.current) notify.partial();
        costSavedBeforeConflict.current = false;
        return;
      }
      notify({ affectsCost: !item || costSaved.current });
      costSaved.current = false;
      onSaved();
    });
  }, [submit, save, notify, onSaved, item]);

  const onSubmit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      onSave();
    },
    [onSave],
  );

  const onNameChange = useCallback(
    (name: LocalizedValue) => setField('name', name),
    [setField],
  );
  const onDescriptionChange = useCallback(
    (description: LocalizedValue) => setField('description', description),
    [setField],
  );
  const onIncludedChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const checked = event.target.checked;
      if (checked) {
        setPriceValid(true);
        setPriceResetKey((key) => key + 1);
      }
      setField('includedInBase', checked);
    },
    [setField],
  );
  const onPriceChange = useCallback(
    (cents: number | null) => setField('priceCents', cents),
    [setField],
  );
  const onUnitChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('unit', event.target.value as Unit),
    [setField],
  );
  const onStatusChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('status', event.target.value as Status),
    [setField],
  );

  const failure = form.error;
  const message =
    failure !== null &&
    failure.kind !== 'stale' &&
    (failure.kind !== 'validation' ||
      failure.fields.some(
        (field) => !renderedFields(form.values).includes(field.path),
      ))
      ? adminErrorMessage(failure)
      : null;

  const languageLabels = {
    en: tFields('languages.en'),
    uk: tFields('languages.uk'),
  };
  const included = form.values.includedInBase;

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {form.conflict ? (
        <ConflictBanner
          changedBy={form.conflict.changedBy}
          changedAt={form.conflict.changedAt}
          revealed={conflictRevealed}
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
      <LocalizedField
        key={`name-${form.resetKey}`}
        label={t('name')}
        value={form.values.name}
        languageLabels={languageLabels}
        requiredForPublishLabel={tFields('requiredForPublish')}
        requiredForPublish={form.values.status === 'PUBLISHED'}
        errors={{ en: form.errors['name.en'], uk: form.errors['name.uk'] }}
        onChange={onNameChange}
      />
      <LocalizedField
        key={`description-${form.resetKey}`}
        label={t('description')}
        value={form.values.description}
        languageLabels={languageLabels}
        requiredForPublishLabel={tFields('requiredForPublish')}
        requiredForPublish={form.values.status === 'PUBLISHED'}
        multiline
        errors={{
          en: form.errors['description.en'],
          uk: form.errors['description.uk'],
        }}
        onChange={onDescriptionChange}
      />
      <Checkbox
        label={t('includedInBase')}
        hint={t('includedHint')}
        checked={included}
        error={form.errors.includedInBase}
        onChange={onIncludedChange}
      />
      <MoneyField
        label={t('price')}
        valueCents={included ? null : form.values.priceCents}
        onChange={onPriceChange}
        onValidityChange={setPriceValid}
        resetKey={form.resetKey + priceResetKey}
        disabled={included}
        negativeMessage={tFields('negativePrice')}
        invalidMessage={tFields('invalidPrice')}
        error={included || !priceValid ? undefined : form.errors.priceCents}
      />
      <Select
        label={t('unit')}
        value={form.values.unit}
        disabled={included}
        error={form.errors.unit}
        onChange={onUnitChange}
      >
        {UNITS.map((unit) => (
          <option key={unit} value={unit}>
            {t(`units.${unit}`)}
          </option>
        ))}
      </Select>
      {item ? (
        <Select
          label={t('status')}
          value={form.values.status}
          error={form.errors.status}
          onChange={onStatusChange}
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {tStatus(status)}
            </option>
          ))}
        </Select>
      ) : null}
      <SaveBar dirty={form.dirty} saving={form.saving} onSave={onSave} />
      {dialog}
    </form>
  );
}
