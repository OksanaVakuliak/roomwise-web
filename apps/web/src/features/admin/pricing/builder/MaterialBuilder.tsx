'use client';

import type { RuleLevel } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useId } from 'react';
import {
  Button,
  Checkbox,
  IconButton,
  SectionHeader,
  Select,
} from '@/components/ui';
import {
  type Addon,
  allowedMeasures,
  type MaterialTemplate,
  PIECE_MEASURE,
} from '@/features/admin/pricing/templates';
import type { AdminCoefficient } from '@/lib/admin-api/coefficients';
import styles from './Builder.module.css';
import { CoefficientPicker } from './CoefficientPicker';
import { levelFlags } from './level-flags';
import { positioned } from './positioned';

export type MaterialBuilderProps = {
  level: RuleLevel;
  template: MaterialTemplate;
  coefficients: readonly AdminCoefficient[];
  onChange: (template: MaterialTemplate) => void;
};

type AddonRowProps = {
  index: number;
  addon: Addon;
  flags: readonly string[];
  coefficients: readonly AdminCoefficient[];
  onChange: (index: number, addon: Addon) => void;
  onRemove: (index: number) => void;
};

function AddonRow({
  index,
  addon,
  flags,
  coefficients,
  onChange,
  onRemove,
}: AddonRowProps) {
  const t = useTranslations('AdminRules.builder.material');
  const tVars = useTranslations('AdminFormula.vars');
  const number = index + 1;

  const handleKind = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      onChange(
        index,
        event.target.value === 'flag'
          ? { kind: 'flag', flag: flags[0], whenTrue: '', whenFalse: '' }
          : { kind: 'coef', key: '' },
      ),
    [index, flags, onChange],
  );
  const handleFlag = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      addon.kind === 'flag' &&
      onChange(index, { ...addon, flag: event.target.value }),
    [index, addon, onChange],
  );
  const handleCoefficient = useCallback(
    (key: string) => onChange(index, { kind: 'coef', key }),
    [index, onChange],
  );
  const handleTrue = useCallback(
    (key: string) =>
      addon.kind === 'flag' && onChange(index, { ...addon, whenTrue: key }),
    [index, addon, onChange],
  );
  const handleFalse = useCallback(
    (key: string) =>
      addon.kind === 'flag' && onChange(index, { ...addon, whenFalse: key }),
    [index, addon, onChange],
  );
  const handleRemove = useCallback(() => onRemove(index), [index, onRemove]);

  return (
    <fieldset className={styles.card}>
      <legend className={styles.legend}>{t('addon', { n: number })}</legend>
      {flags.length > 0 ? (
        <Select label={t('addonKind')} value={addon.kind} onChange={handleKind}>
          <option value="coef">{t('addonCoefficient')}</option>
          <option value="flag">{t('addonCondition')}</option>
        </Select>
      ) : null}
      {addon.kind === 'coef' ? (
        <CoefficientPicker
          label={t('addonCoefficient')}
          value={addon.key}
          coefficients={coefficients}
          onChange={handleCoefficient}
        />
      ) : (
        <>
          <Select
            label={t('addonFlag')}
            value={addon.flag}
            onChange={handleFlag}
          >
            {flags.map((flag) => (
              <option key={flag} value={flag}>
                {tVars(`${flag}.label` as never)}
              </option>
            ))}
          </Select>
          <CoefficientPicker
            label={t('addonWhenTrue')}
            value={addon.whenTrue}
            coefficients={coefficients}
            onChange={handleTrue}
          />
          <CoefficientPicker
            label={t('addonWhenFalse')}
            value={addon.whenFalse}
            coefficients={coefficients}
            onChange={handleFalse}
          />
        </>
      )}
      <div className={styles.actions}>
        <IconButton
          icon="trash"
          label={t('removeAddon', { n: number })}
          onClick={handleRemove}
        />
      </div>
    </fieldset>
  );
}

export function MaterialBuilder({
  level,
  template,
  coefficients,
  onChange,
}: MaterialBuilderProps) {
  const t = useTranslations('AdminRules.builder.material');
  const tVars = useTranslations('AdminFormula.vars');
  const priceId = useId();
  const laborId = useId();
  const piece = template.measure === PIECE_MEASURE;
  const flags = levelFlags(level);
  const measures = allowedMeasures(level);

  const handleMeasure = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => {
      const measure = event.target.value;
      onChange({
        ...template,
        measure,
        waste: measure === PIECE_MEASURE ? false : template.waste,
      });
    },
    [template, onChange],
  );
  const handleWaste = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...template, waste: event.target.checked }),
    [template, onChange],
  );
  const handleAddon = useCallback(
    (index: number, addon: Addon) =>
      onChange({
        ...template,
        addons: template.addons.map((item, at) =>
          at === index ? addon : item,
        ),
      }),
    [template, onChange],
  );
  const handleRemoveAddon = useCallback(
    (index: number) =>
      onChange({
        ...template,
        addons: template.addons.filter((_, at) => at !== index),
      }),
    [template, onChange],
  );
  const handleAddAddon = useCallback(
    () =>
      onChange({
        ...template,
        addons: [...template.addons, { kind: 'coef', key: '' }],
      }),
    [template, onChange],
  );
  const handleLaborEnabled = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...template, labor: event.target.checked ? '' : null }),
    [template, onChange],
  );
  const handleLabor = useCallback(
    (key: string) => onChange({ ...template, labor: key }),
    [template, onChange],
  );

  return (
    <div className={styles.root}>
      <div className={styles.section}>
        <Select
          label={t('measure')}
          hint={piece ? undefined : tVars(`${template.measure}.hint` as never)}
          value={template.measure}
          onChange={handleMeasure}
        >
          {measures.map((measure) => (
            <option key={measure} value={measure}>
              {tVars(`${measure}.label` as never)}
            </option>
          ))}
          <option value={PIECE_MEASURE}>{t('piece')}</option>
        </Select>
        <Checkbox
          label={t('waste')}
          hint={piece ? t('wasteHintPiece') : t('wasteHint')}
          checked={template.waste}
          disabled={piece}
          onChange={handleWaste}
        />
      </div>
      <section className={styles.section} aria-labelledby={priceId}>
        <SectionHeader id={priceId} level={3} title={t('price')} />
        <p className={styles.fixed}>{t('priceBase')}</p>
        <p className={styles.note}>{t('priceHint')}</p>
        <div className={styles.group} role="group" aria-label={t('addons')}>
          {template.addons.length === 0 ? (
            <p className={styles.note}>{t('noAddons')}</p>
          ) : null}
          {positioned(template.addons).map(
            ({ item: addon, position: index }) => (
              <AddonRow
                key={index}
                index={index}
                addon={addon}
                flags={flags}
                coefficients={coefficients}
                onChange={handleAddon}
                onRemove={handleRemoveAddon}
              />
            ),
          )}
        </div>
        <div className={styles.actions}>
          <Button onClick={handleAddAddon}>{t('addAddon')}</Button>
        </div>
      </section>
      <section className={styles.section} aria-labelledby={laborId}>
        <SectionHeader id={laborId} level={3} title={t('labor')} />
        <Checkbox
          label={t('laborEnabled')}
          checked={template.labor !== null}
          onChange={handleLaborEnabled}
        />
        {template.labor !== null ? (
          <>
            <CoefficientPicker
              label={t('laborRate')}
              value={template.labor}
              coefficients={coefficients}
              onChange={handleLabor}
            />
            <p className={styles.note}>
              {piece ? t('laborHintPiece') : t('laborHint')}
            </p>
          </>
        ) : null}
      </section>
    </div>
  );
}
