'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import {
  type AdminCoefficient,
  useCoefficient,
} from '@/lib/admin-api/coefficients';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { CoefficientEditor } from './CoefficientEditor';
import styles from './CoefficientForm.module.css';

export type CoefficientFormProps = { coefficientId?: string };

export function CoefficientForm({ coefficientId }: CoefficientFormProps) {
  const t = useTranslations('AdminCoefficients');
  const tRoot = useTranslations();
  const query = useCoefficient(coefficientId);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const lastSeen = useRef<{ id: string; data: AdminCoefficient } | null>(null);
  const [deleting, setDeleting] = useState(false);
  if (query.data && coefficientId !== undefined) {
    lastSeen.current = { id: coefficientId, data: query.data };
  }

  if (coefficientId === undefined) return <CoefficientEditor />;

  if (query.error && query.data === undefined) {
    const message = adminErrorMessage(toAdminError(query.error));
    return (
      <div className={styles.root}>
        <Banner
          variant="error"
          title={t('form.loadFailed')}
          action={<Button onClick={retry}>{t('form.retry')}</Button>}
        >
          {tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          )}
        </Banner>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className={styles.root}>
        <div role="status" aria-label={t('form.loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      </div>
    );
  }

  const coefficient =
    query.data ??
    (lastSeen.current?.id === coefficientId ? lastSeen.current.data : null);
  if (!coefficient) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <EmptyState
          title={t('form.notFoundTitle')}
          text={t('form.notFoundText')}
          action={
            <ButtonLink kind="outline" href="/admin/pricing/coefficients">
              {t('form.back')}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {query.data === null && !deleting ? (
        <Banner variant="warning" title={t('form.deletedElsewhereTitle')}>
          {t('form.deletedElsewhereText')}
        </Banner>
      ) : null}
      <CoefficientEditor coefficient={coefficient} onDeleting={setDeleting} />
    </div>
  );
}
