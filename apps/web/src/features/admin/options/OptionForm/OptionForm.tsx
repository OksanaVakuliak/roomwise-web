'use client';

import { useLocale, useTranslations } from 'next-intl';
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
  ConfirmDialog,
  FormField,
  LocalizedField,
  type LocalizedValue,
  MoneyField,
  NumberField,
  SegmentedControl,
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
  needsPatch,
  type StagedProgress,
  saveInStages,
} from '@/features/admin/forms/staged-save';
import { useAdminSession } from '@/features/admin/session';
import { useRoomTypes } from '@/lib/admin-api/catalog';
import { useCoefficients } from '@/lib/admin-api/coefficients';
import { adminErrorMessage } from '@/lib/admin-api/errors';
import {
  type AdminOption,
  fetchOption,
  type OptionKind,
  useChangeOptionStatus,
  useCreateOption,
  useUpdateOption,
} from '@/lib/admin-api/options';
import { ChoiceCheckbox } from './ChoiceCheckbox';
import { CoefficientRow } from './CoefficientRow';
import styles from './OptionForm.module.css';
import {
  comparableValues,
  costChanged,
  EMPTY_VALUES,
  hasUnchangedFixedPrice,
  isPerRoom,
  type OptionValues,
  type PriceSource,
  QUANTITY_MAX,
  QUANTITY_MIN,
  renderedFields,
  SCOPES,
  STATUSES,
  type Status,
  toCreateBody,
  toPatchBody,
  toValues,
  UNITS,
  type Unit,
  validate,
  validationError,
} from './option-values';

type Applied = StagedProgress<OptionValues>;

const inCanonicalOrder = (
  ids: readonly string[],
  stored: readonly string[],
  listed: readonly string[],
) => {
  const rank = (id: string) => {
    const position = listed.indexOf(id);
    return position === -1 ? listed.length : position;
  };
  const known = stored.filter((id) => ids.includes(id));
  const rest = ids
    .filter((id) => !known.includes(id))
    .sort((left, right) => rank(left) - rank(right));
  return [...known, ...rest];
};

type OptionFormProps = {
  kind: OptionKind;
  option: AdminOption | null;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function OptionForm({
  kind,
  option,
  onSaved,
  onDirtyChange,
}: OptionFormProps) {
  const t = useTranslations('AdminOptions');
  const tStatus = useTranslations('Admin.status');
  const tFields = useTranslations('Admin.fields');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const { withReauth } = useAdminSession();
  const create = useCreateOption();
  const update = useUpdateOption();
  const changeStatus = useChangeOptionStatus();
  const roomTypes = useRoomTypes();
  const coefficients = useCoefficients();
  const notify = useSaveToast();
  const [priceValid, setPriceValid] = useState(true);
  const [askingZero, setAskingZero] = useState(false);
  const zeroConfirmed = useRef(false);
  const applied = useRef<Applied | null>(null);
  const costSaved = useRef(false);
  const costSavedBeforeConflict = useRef(false);
  const optionId = option?.id;
  const protectedOption = option?.code != null;

  const fetchLatest = useCallback(async () => {
    applied.current = null;
    costSavedBeforeConflict.current = costSaved.current;
    costSaved.current = false;
    const latest = await fetchOption(optionId as string);
    return {
      values: toValues(latest),
      revision: latest.revision,
      changedBy: latest.updatedBy?.login ?? null,
      changedAt: latest.updatedAt,
    };
  }, [optionId]);

  const initial = useMemo(
    () => (option ? toValues(option) : EMPTY_VALUES),
    [option],
  );
  const form = useAdminForm<OptionValues>({
    initial,
    revision: option?.revision ?? null,
    fetchLatest,
    comparable: comparableValues,
  });
  const { adoptSaved, conflict, conflictRevealed, dirty, setField, submit } =
    form;
  const { values, resetKey } = form;
  const { initial: baseline } = form;

  useEffect(() => {
    if (resetKey > 0) {
      applied.current = null;
      costSaved.current = false;
    }
  }, [resetKey]);
  const { dialog } = useLeaveGuard(dirty);
  const { mutateAsync: createAsync } = create;
  const { mutateAsync: updateAsync } = update;
  const { mutateAsync: statusAsync } = changeStatus;

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const serverValues = useCallback(
    () =>
      applied.current?.server ??
      (conflictRevealed && conflict ? conflict.values : baseline),
    [conflictRevealed, conflict, baseline],
  );

  const save = useCallback(
    async (current: OptionValues, revision: string | null) => {
      const failures = validate(current, priceValid);
      if (failures.length > 0) throw validationError(failures);
      const confirmed = zeroConfirmed.current;
      const saved = await withReauth(async () => {
        if (!option) {
          return createAsync(toCreateBody(kind, current, confirmed));
        }
        const prior = applied.current;
        const server0 = serverValues();
        const result = await saveInStages<OptionValues, AdminOption>({
          current,
          server: server0,
          revision: prior?.revision ?? revision ?? option.revision,
          forcePatch: !prior && conflictRevealed,
          patch: (base, server) =>
            updateAsync({
              id: option.id,
              body: toPatchBody(
                current,
                confirmed,
                base,
                protectedOption,
                hasUnchangedFixedPrice(current, server),
              ),
            }),
          changeStatus: (base) =>
            statusAsync({
              id: option.id,
              body: { status: current.status, revision: base },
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
          : { revision: result.revision, values: current };
      });
      return saved;
    },
    [
      kind,
      option,
      protectedOption,
      serverValues,
      conflictRevealed,
      priceValid,
      withReauth,
      createAsync,
      updateAsync,
      statusAsync,
      adoptSaved,
    ],
  );

  const run = useCallback(
    (confirmed: boolean) => {
      zeroConfirmed.current = confirmed;
      costSavedBeforeConflict.current = false;
      void submit(save).then((ok) => {
        if (!ok) {
          if (costSavedBeforeConflict.current) notify.partial();
          costSavedBeforeConflict.current = false;
          return;
        }
        notify({ affectsCost: !option || costSaved.current });
        costSaved.current = false;
        onSaved();
      });
    },
    [submit, save, notify, onSaved, option],
  );

  const onSave = useCallback(() => {
    const server = serverValues();
    const patching = needsPatch(
      values,
      server,
      !applied.current && conflictRevealed,
      comparableValues,
    );
    if (
      values.priceSource === 'fixed' &&
      values.priceCents === 0 &&
      (!option || (patching && !hasUnchangedFixedPrice(values, server))) &&
      validate(values, priceValid).length === 0
    ) {
      setAskingZero(true);
      return;
    }
    run(false);
  }, [values, serverValues, conflictRevealed, option, priceValid, run]);
  const confirmZero = useCallback(() => {
    setAskingZero(false);
    run(true);
  }, [run]);
  const cancelZero = useCallback(() => setAskingZero(false), []);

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
  const onSourceChange = useCallback(
    (source: string) => {
      setPriceValid(true);
      if (source === 'fixed')
        setField('coefficientKeys', baseline.coefficientKeys);
      else setField('priceCents', baseline.priceCents);
      setField('priceSource', source as PriceSource);
    },
    [setField, baseline.coefficientKeys, baseline.priceCents],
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
  const onMinChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('minQuantity', event.target.value),
    [setField],
  );
  const onMaxChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      setField('maxQuantity', event.target.value),
    [setField],
  );
  const onStatusChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setField('status', event.target.value as Status),
    [setField],
  );
  const onCoefficientChange = useCallback(
    (index: number, key: string) => {
      const next = [...values.coefficientKeys];
      if (key === '') next.splice(index, 1);
      else if (index >= next.length) next.push(key);
      else next[index] = key;
      setField('coefficientKeys', next);
    },
    [values.coefficientKeys, setField],
  );
  const onRoomTypeToggle = useCallback(
    (id: string, checked: boolean) =>
      setField(
        'roomTypeIds',
        inCanonicalOrder(
          checked
            ? [...values.roomTypeIds, id]
            : values.roomTypeIds.filter((current) => current !== id),
          baseline.roomTypeIds,
          (roomTypes.data ?? []).map((roomType) => roomType.id),
        ),
      ),
    [values.roomTypeIds, baseline.roomTypeIds, roomTypes.data, setField],
  );
  const onScopeToggle = useCallback(
    (scope: string, checked: boolean) =>
      setField(
        'scopes',
        SCOPES.filter((candidate) =>
          candidate === scope ? checked : values.scopes.includes(candidate),
        ),
      ),
    [values.scopes, setField],
  );

  const failure = form.error;
  const message =
    failure !== null &&
    failure.kind !== 'stale' &&
    (failure.kind !== 'validation' ||
      failure.fields.some(
        (field) =>
          !renderedFields(values, option !== null).includes(field.path),
      ))
      ? adminErrorMessage(failure)
      : null;

  const languageLabels = {
    en: tFields('languages.en'),
    uk: tFields('languages.uk'),
  };
  const coefficientRows = [...values.coefficientKeys, ''].map((key, index) => ({
    id: `row-${index}`,
    key,
  }));
  const fixed = values.priceSource === 'fixed';
  const statusLocked = protectedOption && baseline.status === 'PUBLISHED';
  const sourceOptions = [
    { value: 'fixed', label: t('priceSource.fixed') },
    { value: 'coefficients', label: t('priceSource.coefficients') },
  ];

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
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
      <LocalizedField
        key={`name-${form.resetKey}`}
        label={t('name')}
        value={values.name}
        languageLabels={languageLabels}
        requiredForPublishLabel={tFields('requiredForPublish')}
        requiredForPublish={values.status === 'PUBLISHED'}
        errors={{ en: form.errors['name.en'], uk: form.errors['name.uk'] }}
        onChange={onNameChange}
      />
      <LocalizedField
        key={`description-${form.resetKey}`}
        label={t('description')}
        value={values.description}
        languageLabels={languageLabels}
        requiredForPublishLabel={tFields('requiredForPublish')}
        requiredForPublish={values.status === 'PUBLISHED'}
        multiline
        errors={{
          en: form.errors['description.en'],
          uk: form.errors['description.uk'],
        }}
        onChange={onDescriptionChange}
      />
      <SegmentedControl
        label={t('priceSource.label')}
        value={values.priceSource}
        options={sourceOptions}
        onValueChange={onSourceChange}
      />
      {fixed ? (
        <MoneyField
          label={t('price')}
          valueCents={values.priceCents}
          onChange={onPriceChange}
          onValidityChange={setPriceValid}
          resetKey={form.resetKey}
          negativeMessage={tFields('negativePrice')}
          invalidMessage={tFields('invalidPrice')}
          error={priceValid ? form.errors.priceCents : undefined}
        />
      ) : (
        <FormField
          group
          label={t('coefficientsLabel')}
          hint={t('coefficientsHint')}
          loading={coefficients.isPending}
          error={
            coefficients.isError
              ? t('coefficientsFailed')
              : form.errors.priceCoefficientKeys
          }
        >
          {() => (
            <div className={styles.coefficients}>
              {coefficientRows.map(({ id, key }, index) => (
                <CoefficientRow
                  key={id}
                  index={index}
                  value={key}
                  chosen={values.coefficientKeys}
                  coefficients={coefficients.data ?? []}
                  onChange={onCoefficientChange}
                />
              ))}
            </div>
          )}
        </FormField>
      )}
      <Select
        label={t('unit')}
        value={values.unit}
        disabled={protectedOption}
        hint={protectedOption ? t('unitLockedHint') : undefined}
        error={form.errors.unit}
        onChange={onUnitChange}
      >
        {UNITS.map((unit) => (
          <option key={unit} value={unit}>
            {t(`units.${unit}`)}
          </option>
        ))}
      </Select>
      {values.unit === 'PIECE' ? (
        <div className={styles.bounds}>
          <NumberField
            label={t('quantity.min')}
            min={QUANTITY_MIN}
            max={QUANTITY_MAX}
            step={1}
            value={values.minQuantity}
            error={form.errors.minQuantity}
            onChange={onMinChange}
          />
          <NumberField
            label={t('quantity.max')}
            min={QUANTITY_MIN}
            max={QUANTITY_MAX}
            step={1}
            value={values.maxQuantity}
            error={form.errors.maxQuantity}
            onChange={onMaxChange}
          />
        </div>
      ) : null}
      {isPerRoom(values.unit) ? (
        <FormField
          group
          label={t('roomTypes.label')}
          hint={t('roomTypes.hint')}
          loading={roomTypes.isPending}
          error={
            roomTypes.isError ? t('roomTypes.failed') : form.errors.roomTypeIds
          }
        >
          {() => (
            <div className={styles.choices}>
              {(roomTypes.data ?? []).map((roomType) => (
                <ChoiceCheckbox
                  key={roomType.id}
                  value={roomType.id}
                  label={roomType.name[locale] || roomType.name.en}
                  checked={values.roomTypeIds.includes(roomType.id)}
                  onToggle={onRoomTypeToggle}
                />
              ))}
            </div>
          )}
        </FormField>
      ) : null}
      <FormField group label={t('scopes.label')} error={form.errors.scopes}>
        {() => (
          <div className={styles.choices}>
            {SCOPES.map((scope) => (
              <ChoiceCheckbox
                key={scope}
                value={scope}
                label={t(`scopes.${scope}`)}
                checked={values.scopes.includes(scope)}
                onToggle={onScopeToggle}
              />
            ))}
          </div>
        )}
      </FormField>
      {option ? (
        <Select
          label={t('status')}
          value={values.status}
          disabled={statusLocked}
          hint={statusLocked ? t('statusLockedHint') : undefined}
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
      <SaveBar dirty={dirty} saving={form.saving} onSave={onSave} />
      <ConfirmDialog
        open={askingZero}
        title={t('zeroPrice.title')}
        description={t('zeroPrice.description')}
        confirmLabel={t('zeroPrice.confirm')}
        cancelLabel={t('zeroPrice.cancel')}
        closeLabel={t('zeroPrice.close')}
        onConfirm={confirmZero}
        onCancel={cancelZero}
      />
      {dialog}
    </form>
  );
}
