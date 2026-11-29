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
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { type AdminRule, useRule } from '@/lib/admin-api/rules';
import { RuleEditor } from './RuleEditor';
import styles from './RuleForm.module.css';

export type RuleFormProps = { ruleId?: string };

export function RuleForm({ ruleId }: RuleFormProps) {
  const t = useTranslations('AdminRules');
  const tRoot = useTranslations();
  const query = useRule(ruleId);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const lastSeen = useRef<{ id: string; data: AdminRule } | null>(null);
  const [deleting, setDeleting] = useState(false);
  if (query.data && ruleId !== undefined) {
    lastSeen.current = { id: ruleId, data: query.data };
  }

  if (ruleId === undefined) return <RuleEditor />;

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

  const rule =
    query.data ??
    (lastSeen.current?.id === ruleId ? lastSeen.current.data : null);
  if (!rule) {
    return (
      <div className={styles.root}>
        <PageTitle>{t('title')}</PageTitle>
        <EmptyState
          title={t('form.notFoundTitle')}
          text={t('form.notFoundText')}
          action={
            <ButtonLink kind="outline" href="/admin/pricing/rules">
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
      <RuleEditor rule={rule} onDeleting={setDeleting} />
    </div>
  );
}
