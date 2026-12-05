'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useState } from 'react';
import {
  Banner,
  Button,
  ConfirmDialog,
  DisabledReason,
  KeyValueGrid,
  NumberField,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import {
  ConflictBanner,
  SaveBar,
  useAdminForm,
  useLeaveGuard,
  useSaveToast,
} from '@/features/admin/forms';
import { useAdminSession, useCan } from '@/features/admin/session';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import {
  type AdminSettings as AdminSettingsData,
  fetchSettings,
  useSettings,
  useUpdateSettings,
} from '@/lib/admin-api/settings';
import { checkPricingData, usePricingData } from '@/stores/pricing-data';
import { usePricingDataSync } from '@/stores/use-pricing-data-sync';
import styles from './AdminSettings.module.css';

type Values = { calculationValidityDays: string; leadRetentionDays: string };

const toValues = (settings: AdminSettingsData): Values => ({
  calculationValidityDays: String(settings.calculationValidityDays),
  leadRetentionDays: String(settings.leadRetentionDays),
});

const parseDays = (raw: string) => {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= 1 && days <= 365 ? days : null;
};

const fetchLatest = async () => {
  const latest = await fetchSettings();
  return {
    values: toValues(latest),
    revision: latest.revision,
    changedBy: latest.updatedBy?.login ?? null,
    changedAt: latest.updatedAt,
  };
};

function LimitsSection() {
  const t = useTranslations('AdminSettings');
  const format = useFormatter();
  usePricingDataSync();
  const limits = usePricingData((state) => state.data?.limits ?? null);
  const status = usePricingData((state) => state.status);
  const retry = useCallback(() => void checkPricingData(), []);

  const range = (
    key: 'areaRange' | 'countRange' | 'lengthRange',
    bounds: { min: number; max: number },
  ) =>
    t(`limits.${key}`, {
      min: format.number(bounds.min),
      max: format.number(bounds.max),
    });

  let body;
  if (limits) {
    body = (
      <>
        <p className={styles.note}>{t('limits.note')}</p>
        <KeyValueGrid
          items={[
            {
              key: 'totalArea',
              label: t('limits.totalArea'),
              value: range('areaRange', limits.totalAreaSqm),
            },
            {
              key: 'rooms',
              label: t('limits.rooms'),
              value: range('countRange', limits.rooms),
            },
            {
              key: 'roomSide',
              label: t('limits.roomSide'),
              value: range('lengthRange', limits.roomSideM),
            },
            {
              key: 'roomHeight',
              label: t('limits.roomHeight'),
              value: range('lengthRange', limits.roomHeightM),
            },
          ]}
        />
      </>
    );
  } else if (status === 'error') {
    body = (
      <Banner
        variant="error"
        action={<Button onClick={retry}>{t('limits.retry')}</Button>}
      >
        {t('limits.loadFailed')}
      </Banner>
    );
  } else {
    body = (
      <div role="status" aria-label={t('limits.loading')}>
        <Skeleton variant="block" height="3rem" />
      </div>
    );
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{t('limits.title')}</h2>
      {body}
    </section>
  );
}

type EditorProps = { settings: AdminSettingsData };

function SettingsEditor({ settings }: EditorProps) {
  const t = useTranslations('AdminSettings');
  const tRoot = useTranslations();
  const format = useFormatter();
  const notify = useSaveToast();
  const can = useCan('settings');
  const { withReauth } = useAdminSession();
  const update = useUpdateSettings();
  const form = useAdminForm<Values>({
    initial: toValues(settings),
    revision: settings.revision,
    fetchLatest,
  });
  const { dialog } = useLeaveGuard(form.dirty);
  const { values, setField, submit, initial } = form;
  const { mutateAsync } = update;
  const [invalid, setInvalid] = useState(false);
  const [retentionInvalid, setRetentionInvalid] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setInvalid(false);
      setField('calculationValidityDays', event.target.value);
    },
    [setField],
  );

  const onRetentionChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setRetentionInvalid(false);
      setField('leadRetentionDays', event.target.value);
    },
    [setField],
  );

  const persist = useCallback(
    async (current: Values, revision: string | null) => {
      const saved = await withReauth(() =>
        mutateAsync({
          calculationValidityDays: Number(
            current.calculationValidityDays.trim(),
          ),
          leadRetentionDays: Number(current.leadRetentionDays.trim()),
          revision: revision ?? '',
        }),
      );
      return { revision: saved.revision, values: toValues(saved) };
    },
    [withReauth, mutateAsync],
  );

  const save = useCallback(async () => {
    if (await submit(persist)) notify({ affectsCost: false });
  }, [submit, persist, notify]);

  const onSave = useCallback(async () => {
    const validityValid = parseDays(values.calculationValidityDays) !== null;
    const retention = parseDays(values.leadRetentionDays);
    setInvalid(!validityValid);
    setRetentionInvalid(retention === null);
    if (!validityValid || retention === null) return;
    if (retention < Number(initial.leadRetentionDays)) {
      setConfirming(true);
      return;
    }
    await save();
  }, [values, initial.leadRetentionDays, save]);

  const onConfirmDecrease = useCallback(() => {
    setConfirming(false);
    void save();
  }, [save]);

  const onCancelDecrease = useCallback(() => setConfirming(false), []);

  const message =
    form.error && form.error.kind !== 'stale'
      ? adminErrorMessage(form.error)
      : null;
  return (
    <div className={styles.root}>
      <PageTitle>{t('title')}</PageTitle>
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
      <div className={styles.columns}>
        <section className={styles.section}>
          <h2 className={styles.heading}>{t('validity.title')}</h2>
          <NumberField
            label={t('validity.label')}
            unit={t('validity.unit')}
            hint={t('validity.hint')}
            min={1}
            max={365}
            step={1}
            value={values.calculationValidityDays}
            disabled={!can.allowed}
            error={
              invalid
                ? t('validity.invalid')
                : form.errors.calculationValidityDays
            }
            onChange={onChange}
          />
        </section>
        <section className={styles.section}>
          <h2 className={styles.heading}>{t('leads.title')}</h2>
          <p className={styles.note}>{t('leads.note')}</p>
          <NumberField
            label={t('leads.label')}
            unit={t('leads.unit')}
            hint={t('leads.hint')}
            min={1}
            max={365}
            step={1}
            value={values.leadRetentionDays}
            disabled={!can.allowed}
            error={
              retentionInvalid
                ? t('leads.invalid')
                : form.errors.leadRetentionDays
            }
            onChange={onRetentionChange}
          />
          <p className={styles.note}>
            {settings.lastRetentionRunAt
              ? t('leads.lastRun', {
                  date: format.dateTime(new Date(settings.lastRetentionRunAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }),
                })
              : t('leads.neverRun')}
          </p>
        </section>
        <LimitsSection />
      </div>
      {can.allowed ? (
        <SaveBar dirty={form.dirty} saving={form.saving} onSave={onSave} />
      ) : (
        <DisabledReason reason={can.reason}>
          <Button kind="fill">{t('validity.submit')}</Button>
        </DisabledReason>
      )}
      <ConfirmDialog
        open={confirming}
        title={t('leads.decrease.title')}
        description={t('leads.decrease.description', {
          days: Number(values.leadRetentionDays),
        })}
        confirmLabel={t('leads.decrease.confirm')}
        cancelLabel={t('leads.decrease.cancel')}
        closeLabel={t('leads.decrease.close')}
        tone="danger"
        onConfirm={onConfirmDecrease}
        onCancel={onCancelDecrease}
      />
      {dialog}
    </div>
  );
}

export function AdminSettings() {
  const t = useTranslations('AdminSettings');
  const tRoot = useTranslations();
  const query = useSettings();
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  if (query.error && query.data === undefined) {
    const message = adminErrorMessage(toAdminError(query.error));
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <Banner
          variant="error"
          title={t('loadFailed')}
          action={<Button onClick={retry}>{t('retry')}</Button>}
        >
          {tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          )}
        </Banner>
      </div>
    );
  }

  if (!query.data) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <div role="status" aria-label={t('loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      </div>
    );
  }

  return <SettingsEditor settings={query.data} />;
}
