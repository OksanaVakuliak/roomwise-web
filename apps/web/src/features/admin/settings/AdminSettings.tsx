'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useState } from 'react';
import {
  Banner,
  Button,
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

type Values = { calculationValidityDays: string };

const toValues = (settings: AdminSettingsData): Values => ({
  calculationValidityDays: String(settings.calculationValidityDays),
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
  const { values, setField, submit } = form;
  const { mutateAsync } = update;
  const [invalid, setInvalid] = useState(false);

  const onChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setInvalid(false);
      setField('calculationValidityDays', event.target.value);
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
          revision: revision ?? '',
        }),
      );
      return { revision: saved.revision, values: toValues(saved) };
    },
    [withReauth, mutateAsync],
  );

  const onSave = useCallback(async () => {
    if (parseDays(values.calculationValidityDays) === null) {
      setInvalid(true);
      return;
    }
    if (await submit(persist)) notify({ affectsCost: false });
  }, [values, submit, persist, notify]);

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
        {can.allowed ? (
          <SaveBar dirty={form.dirty} saving={form.saving} onSave={onSave} />
        ) : (
          <DisabledReason reason={can.reason}>
            <Button kind="fill">{t('validity.submit')}</Button>
          </DisabledReason>
        )}
      </section>
      <LimitsSection />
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
