'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useMemo,
  useState,
} from 'react';
import {
  Banner,
  Button,
  ConfirmDialog,
  KeyValueGrid,
  type KeyValueItem,
  NumberField,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import { useAdminSession } from '@/features/admin/session';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import {
  useClearManualExchangeRate,
  useExchangeRate,
  useSetManualExchangeRate,
} from '@/lib/admin-api/exchange-rate';
import { rateDate } from '@/lib/format';
import { toast } from '@/lib/toast';
import styles from './ExchangeRate.module.css';

const RATE_PATTERN = /^\d{1,8}(?:[.,]\d{1,4})?$/;

const normalize = (raw: string) => raw.trim().replace(',', '.');

const isValidRate = (raw: string) =>
  RATE_PATTERN.test(raw.trim()) && Number(normalize(raw)) > 0;

export function ExchangeRate() {
  const t = useTranslations('AdminPricing.exchangeRate');
  const tRoot = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const { withReauth } = useAdminSession();
  const query = useExchangeRate();
  const setManual = useSetManualExchangeRate();
  const clearManual = useClearManualExchangeRate();
  const { refetch } = query;
  const { mutateAsync: setAsync, reset: resetSet } = setManual;
  const { mutateAsync: clearAsync, reset: resetClear } = clearManual;
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const retry = useCallback(() => void refetch(), [refetch]);
  const openConfirm = useCallback(() => setConfirming(true), []);
  const closeConfirm = useCallback(() => setConfirming(false), []);

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value);
    setInvalid(false);
  }, []);

  const onSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!isValidRate(draft)) {
        setInvalid(true);
        return;
      }
      resetClear();
      try {
        await withReauth(() => setAsync({ rate: normalize(draft) }));
      } catch {
        return;
      }
      setDraft('');
      toast.success(t('form.saved'));
    },
    [draft, withReauth, setAsync, resetClear, t],
  );

  const onCancelManual = useCallback(async () => {
    setConfirming(false);
    resetSet();
    try {
      await withReauth(() => clearAsync());
    } catch {
      return;
    }
    toast.success(t('cancel.done'));
  }, [withReauth, clearAsync, resetSet, t]);

  const rate = useCallback(
    (value: string) =>
      format.number(Number(value), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      }),
    [format],
  );

  const status = query.data;
  const busy = setManual.isPending || clearManual.isPending;

  const items = useMemo<KeyValueItem[]>(() => {
    if (!status) return [];
    const point = (value: { rate: string; date: string } | null) =>
      value
        ? t('onDate', {
            rate: rate(value.rate),
            date: rateDate(value.date, locale),
          })
        : t('notSet');
    const active = status.active
      ? `${t('onDate', {
          rate: rate(status.active.rate),
          date: rateDate(status.active.date, locale),
        })} · ${t(`source.${status.active.source}`)}`
      : t('noRate');
    return [
      { key: 'active', label: t('active'), value: active },
      { key: 'official', label: t('official'), value: point(status.official) },
      { key: 'manual', label: t('manual'), value: point(status.manual) },
      {
        key: 'lastSuccess',
        label: t('lastSuccess'),
        value: status.lastSuccessfulFetchDate
          ? rateDate(status.lastSuccessfulFetchDate, locale)
          : t('never'),
      },
      {
        key: 'lastAttempt',
        label: t('lastAttempt'),
        value: status.lastAttemptAt
          ? format.dateTime(new Date(status.lastAttemptAt), {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
          : t('never'),
      },
    ];
  }, [status, t, rate, locale, format]);

  const translate = (error: unknown) => {
    const message = adminErrorMessage(toAdminError(error));
    return tRoot(
      `${message.namespace}.${message.key}` as never,
      message.values as never,
    );
  };

  if (query.error && query.data === undefined) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <Banner
          variant="error"
          title={t('loadFailed')}
          action={<Button onClick={retry}>{t('retry')}</Button>}
        >
          {translate(query.error)}
        </Banner>
      </div>
    );
  }

  if (!status) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <div role="status" aria-label={t('loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      </div>
    );
  }

  const failure = setManual.error ?? clearManual.error;
  const stale = status.staleSince !== null || status.lastError !== null;
  const staleDate = status.lastSuccessfulFetchDate
    ? rateDate(status.lastSuccessfulFetchDate, locale)
    : t('never');

  return (
    <div className={styles.root}>
      <PageTitle>{t('title')}</PageTitle>
      {stale ? (
        <Banner variant="warning" title={t('staleTitle')}>
          <p>{t('staleText', { date: staleDate })}</p>
          {status.lastError ? (
            <p>{t('errorText', { error: status.lastError })}</p>
          ) : null}
        </Banner>
      ) : null}
      {failure ? <Banner variant="error">{translate(failure)}</Banner> : null}
      <div className={styles.columns}>
        <KeyValueGrid items={items} />
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <h2 className={styles.heading}>{t('form.title')}</h2>
          <p className={styles.description}>{t('form.description')}</p>
          <NumberField
            label={t('form.label')}
            hint={t('form.hint')}
            unit={t('unit')}
            decimal
            value={draft}
            error={invalid ? t('form.invalid') : undefined}
            onChange={onChange}
          />
          <div className={styles.actions}>
            <Button
              type="submit"
              kind="fill"
              disabled={clearManual.isPending}
              loading={setManual.isPending}
              loadingLabel={t('form.submitting')}
            >
              {t('form.submit')}
            </Button>
            {status.manual ? (
              <Button kind="outline" disabled={busy} onClick={openConfirm}>
                {t('cancel.button')}
              </Button>
            ) : null}
          </div>
        </form>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('cancel.title')}
        description={t('cancel.description')}
        confirmLabel={t('cancel.confirm')}
        cancelLabel={t('cancel.dismiss')}
        closeLabel={t('cancel.close')}
        onConfirm={onCancelManual}
        onCancel={closeConfirm}
      />
    </div>
  );
}
