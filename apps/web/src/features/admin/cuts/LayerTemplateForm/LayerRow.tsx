'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback } from 'react';
import {
  Checkbox,
  Hatch,
  IconButton,
  LocalizedField,
  type LocalizedValue,
  NumberField,
  Select,
  TextField,
} from '@/components/ui';
import styles from './LayerTemplateForm.module.css';
import {
  BINDING_KINDS,
  type BindingKind,
  EXISTING_FROM,
  type ExistingFrom,
  HATCHES,
  type Hatch as HatchName,
  HEATED_FLOOR,
  type HeatedFloor,
  hasTarget,
  KEY_PATTERN,
  type LayerRole,
  type LayerValue,
  ROLES,
} from './layer-values';

export type TargetOption = { value: string; label: string };

export type TargetOptions = {
  coefficients: TargetOption[];
  baseRules: TargetOption[];
  options: TargetOption[];
  conditionOptions: TargetOption[];
  loading: boolean;
};

type LayerRowProps = {
  layer: LayerValue;
  index: number;
  resetKey: number;
  errors: Record<string, string>;
  targets: TargetOptions;
  onChange: (uid: string, patch: Partial<LayerValue>) => void;
  onRemove: (uid: string) => void;
};

export function LayerRow({
  layer,
  index,
  resetKey,
  errors,
  targets,
  onChange,
  onRemove,
}: LayerRowProps) {
  const t = useTranslations('AdminCuts.templates.form');
  const cuts = useTranslations('AdminCuts');
  const tFields = useTranslations('Admin.fields');
  const locale = useLocale() as 'en' | 'uk';
  const { uid, bindingKind } = layer;
  const finish = bindingKind === 'FINISH';
  const path = `layers.${index}`;
  const trimmedKey = layer.key.trim();
  const keyError =
    errors[`${path}.key`] && trimmedKey !== '' && !KEY_PATTERN.test(trimmedKey)
      ? t('layerKeyFormat')
      : errors[`${path}.key`];
  const displayName = layer.name[locale] || t('unnamedLayer');

  const onKey = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange(uid, { key: event.target.value }),
    [onChange, uid],
  );
  const onName = useCallback(
    (name: LocalizedValue) => onChange(uid, { name }),
    [onChange, uid],
  );
  const onHatch = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, { hatch: event.target.value as HatchName }),
    [onChange, uid],
  );
  const onThickness = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange(uid, { thickness: event.target.value }),
    [onChange, uid],
  );
  const onRole = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, { role: event.target.value as LayerRole }),
    [onChange, uid],
  );
  const onKind = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, {
        bindingKind: event.target.value as BindingKind,
        targetId: '',
        ...(event.target.value === 'FINISH'
          ? {
              thickness: '',
              existingFrom: [],
              heatedFloor: 'any' as const,
              whenOptionId: '',
            }
          : {}),
      }),
    [onChange, uid],
  );
  const onTarget = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, { targetId: event.target.value }),
    [onChange, uid],
  );
  const onHeated = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, { heatedFloor: event.target.value as HeatedFloor }),
    [onChange, uid],
  );
  const onWhenOption = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(uid, { whenOptionId: event.target.value }),
    [onChange, uid],
  );
  const onExisting = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const stage = event.target.value as ExistingFrom;
      const next = event.target.checked
        ? [...layer.existingFrom, stage]
        : layer.existingFrom.filter((item) => item !== stage);
      onChange(uid, { existingFrom: next });
    },
    [onChange, uid, layer.existingFrom],
  );
  const handleRemove = useCallback(() => onRemove(uid), [onRemove, uid]);

  const whenOptions =
    layer.whenOptionId === '' ||
    targets.loading ||
    targets.conditionOptions.some((item) => item.value === layer.whenOptionId)
      ? targets.conditionOptions
      : [
          ...targets.conditionOptions,
          {
            value: layer.whenOptionId,
            label: t('missingChoice', { value: layer.whenOptionId }),
          },
        ];

  const targetSelect = () => {
    if (!hasTarget(bindingKind)) return null;
    const config = {
      ACCESSORY: {
        label: t('coefficient'),
        placeholder: t('coefficientPlaceholder'),
        items: targets.coefficients,
      },
      BASE: {
        label: t('rule'),
        placeholder: t('rulePlaceholder'),
        items: targets.baseRules,
      },
      PREP: {
        label: t('rule'),
        placeholder: t('rulePrepPlaceholder'),
        items: targets.baseRules,
      },
      OPTION: {
        label: t('option'),
        placeholder: t('optionPlaceholder'),
        items: targets.options,
      },
    }[bindingKind as 'ACCESSORY' | 'BASE' | 'PREP' | 'OPTION'];
    return (
      <Select
        label={config.label}
        placeholder={config.placeholder}
        value={layer.targetId}
        error={errors[`${path}.targetId`]}
        loading={targets.loading}
        loadingLabel={t('loadingOptions')}
        onChange={onTarget}
      >
        {config.items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
    );
  };

  return (
    <div
      className={styles.layer}
      role="group"
      aria-label={t('layerGroup', { n: index + 1 })}
    >
      <div className={styles.layerHead}>
        <span className={styles.layerTitle}>{displayName}</span>
        <IconButton
          icon="trash"
          label={t('remove', { name: displayName })}
          onClick={handleRemove}
        />
      </div>
      <div className={styles.fields}>
        <TextField
          label={t('layerKey')}
          hint={t('layerKeyHint')}
          value={layer.key}
          error={keyError}
          autoComplete="off"
          onChange={onKey}
        />
        <Select label={t('role')} value={layer.role} onChange={onRole}>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {cuts(`roles.${role}`)}
            </option>
          ))}
        </Select>
      </div>
      <LocalizedField
        key={`${uid}-${resetKey}`}
        label={t('layerName')}
        value={layer.name}
        languageLabels={{
          en: tFields('languages.en'),
          uk: tFields('languages.uk'),
        }}
        requiredForPublishLabel={tFields('requiredForPublish')}
        requiredForPublish
        errors={{
          en: errors[`${path}.name.en`],
          uk: errors[`${path}.name.uk`],
        }}
        onChange={onName}
      />
      <div className={styles.fields}>
        <div className={styles.hatch}>
          <Select label={t('hatch')} value={layer.hatch} onChange={onHatch}>
            {HATCHES.map((hatch) => (
              <option key={hatch} value={hatch}>
                {cuts(`hatches.${hatch}`)}
              </option>
            ))}
          </Select>
          <span className={styles.swatch}>
            <Hatch material={layer.hatch} />
          </span>
        </div>
        {finish ? null : (
          <NumberField
            label={t('thickness')}
            unit={t('thicknessUnit')}
            min={0.1}
            max={200}
            step="any"
            value={layer.thickness}
            error={errors[`${path}.thickness`]}
            onChange={onThickness}
          />
        )}
      </div>
      <div className={styles.fields}>
        <Select label={t('binding')} value={bindingKind} onChange={onKind}>
          {BINDING_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {cuts(`bindings.${kind}`)}
            </option>
          ))}
        </Select>
        {targetSelect()}
      </div>
      {finish ? null : (
        <>
          <fieldset className={styles.existing}>
            <legend className={styles.legend}>{t('existingFrom')}</legend>
            <p className={styles.hint}>{t('existingFromHint')}</p>
            <div className={styles.stages}>
              {EXISTING_FROM.map((stage) => (
                <Checkbox
                  key={stage}
                  label={cuts(`existing.${stage}`)}
                  value={stage}
                  checked={layer.existingFrom.includes(stage)}
                  onChange={onExisting}
                />
              ))}
            </div>
            {errors[`${path}.existingFrom`] ? (
              <p className={styles.error}>{errors[`${path}.existingFrom`]}</p>
            ) : null}
          </fieldset>
          <Select
            label={t('heatedFloor')}
            value={layer.heatedFloor}
            error={errors[`${path}.heatedFloor`]}
            onChange={onHeated}
          >
            {HEATED_FLOOR.map((item) => (
              <option key={item} value={item}>
                {t(`heatedFloorOptions.${item}`)}
              </option>
            ))}
          </Select>
          <Select
            label={t('whenOption')}
            placeholder={t('whenOptionNone')}
            value={layer.whenOptionId}
            error={errors[`${path}.whenOptionId`]}
            loading={targets.loading}
            loadingLabel={t('loadingOptions')}
            onChange={onWhenOption}
          >
            {whenOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </>
      )}
    </div>
  );
}
