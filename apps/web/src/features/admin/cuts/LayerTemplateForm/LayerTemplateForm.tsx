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
import { useLayerTemplate } from '@/lib/admin-api/cuts';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { ApiRequestError } from '@/lib/api/request-error';
import { LayerTemplateEditor } from './LayerTemplateEditor';
import styles from './LayerTemplateForm.module.css';

const LIST_HREF = '/admin/cuts/layer-templates';

export type LayerTemplateFormProps = { templateId?: string };

export function LayerTemplateForm({ templateId }: LayerTemplateFormProps) {
  const t = useTranslations('AdminCuts.templates.form');
  const tRoot = useTranslations();
  const query = useLayerTemplate(templateId);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);

  if (templateId === undefined) return <LayerTemplateEditor />;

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
      <LayerTemplateEditor template={query.data} />
    </div>
  );
}
