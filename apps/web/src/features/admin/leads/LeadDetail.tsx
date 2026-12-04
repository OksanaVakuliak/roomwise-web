'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { useLead } from '@/lib/admin-api/leads';
import { ApiRequestError } from '@/lib/api/request-error';
import styles from './LeadDetail.module.css';
import { LeadView } from './LeadView';

const LIST_HREF = '/admin/leads';

export type LeadDetailProps = { leadId: string };

export function LeadDetail({ leadId }: LeadDetailProps) {
  const t = useTranslations('AdminLeads.detail');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const query = useLead(leadId, locale);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  const missing =
    query.error instanceof ApiRequestError &&
    (query.error.status === 404 || query.error.status === 400);

  if (missing && !query.data) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('metaTitle')}</PageTitle>
        <EmptyState
          title={t('notFoundTitle')}
          text={t('notFoundText')}
          action={
            <ButtonLink kind="outline" href={LIST_HREF}>
              {t('back')}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  if (query.error && !query.data) {
    const message = adminErrorMessage(toAdminError(query.error));
    return (
      <div className={styles.root}>
        <PageTitle>{t('metaTitle')}</PageTitle>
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
        <div role="status" aria-label={t('loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      </div>
    );
  }

  return <LeadView lead={query.data} />;
}
