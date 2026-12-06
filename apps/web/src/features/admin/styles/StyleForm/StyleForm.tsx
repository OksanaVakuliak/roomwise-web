'use client';

import { useTranslations } from 'next-intl';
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
import { useStyle } from '@/lib/admin-api/styles';
import { ApiRequestError } from '@/lib/api/request-error';
import { StyleEditor } from './StyleEditor';
import styles from './StyleForm.module.css';

export type StyleFormProps = { styleId?: string };

export function StyleForm({ styleId }: StyleFormProps) {
  const t = useTranslations('AdminStyles.form');
  const tRoot = useTranslations();
  const query = useStyle(styleId);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  if (styleId === undefined) return <StyleEditor />;

  const missing =
    query.error instanceof ApiRequestError && query.error.status === 404;

  if (missing && !query.data) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <EmptyState
          title={t('notFoundTitle')}
          text={t('notFoundText')}
          action={
            <ButtonLink kind="outline" href="/admin/styles">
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

  if (query.isPending) {
    return (
      <div className={styles.root}>
        <div role="status" aria-label={t('loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {missing ? (
        <Banner variant="warning" title={t('deletedElsewhereTitle')}>
          {t('deletedElsewhereText')}
        </Banner>
      ) : null}
      <StyleEditor current={query.data} />
    </div>
  );
}
