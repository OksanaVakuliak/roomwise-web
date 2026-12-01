'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import { useAdminSession } from '@/features/admin/session';
import { Link } from '@/i18n/navigation';
import { useCategories, useMaterialTypes } from '@/lib/admin-api/catalog';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import {
  type AdminRule,
  useReorderRules,
  useRules,
} from '@/lib/admin-api/rules';
import { RuleGroup } from './RuleGroup';
import styles from './RuleList.module.css';
import { groupOf, RULE_GROUPS, type RuleGroupKey } from './rule-values';

const SORTABLE_GROUPS: ReadonlySet<RuleGroupKey> = new Set(['base', 'object']);

const bySortOrder = (a: AdminRule, b: AdminRule) => a.sortOrder - b.sortOrder;

export function RuleList() {
  const t = useTranslations('AdminRules');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const query = useRules();
  const categories = useCategories();
  const materialTypes = useMaterialTypes();
  const reorder = useReorderRules();
  const { withReauth } = useAdminSession();
  const [pending, setPending] = useState<string[] | null>(null);
  const [failure, setFailure] = useState<AdminError | null>(null);
  const { refetch } = query;
  const { mutateAsync } = reorder;
  const retry = useCallback(() => void refetch(), [refetch]);

  const ordered = useMemo(() => {
    const items = [...(query.data?.items ?? [])].sort(bySortOrder);
    if (!pending) return items;
    const byId = new Map(items.map((rule) => [rule.id, rule]));
    const queue = pending.flatMap((id) => byId.get(id) ?? []);
    return items.map((rule) =>
      rule.level === 'OBJECT' ? (queue.shift() ?? rule) : rule,
    );
  }, [query.data, pending]);

  const grouped = useMemo(() => {
    const result = Object.fromEntries(
      RULE_GROUPS.map((group) => [group, [] as AdminRule[]]),
    ) as Record<RuleGroupKey, AdminRule[]>;
    for (const rule of ordered) result[groupOf(rule)].push(rule);
    return result;
  }, [ordered]);

  const targetOf = useCallback(
    (rule: AdminRule) => {
      if (rule.level === 'SURFACE' && rule.surface) {
        return t(`surfaces.${rule.surface}`);
      }
      const category = categories.data?.find(
        (item) => item.id === rule.categoryId,
      )?.name[locale];
      const material = materialTypes.data?.find(
        (item) => item.id === rule.materialTypeId,
      )?.name[locale];
      return [material, category].filter(Boolean).join(' · ');
    },
    [categories.data, materialTypes.data, locale, t],
  );

  const onReorder = useCallback(
    async (group: RuleGroupKey, next: AdminRule[]) => {
      const queue = [...next];
      const ids = ordered
        .filter((rule) => rule.level === 'OBJECT')
        .map((rule) =>
          groupOf(rule) === group ? (queue.shift()?.id ?? rule.id) : rule.id,
        );
      setFailure(null);
      setPending(ids);
      try {
        await withReauth(() => mutateAsync({ ids }));
      } catch (error) {
        setFailure(toAdminError(error));
      } finally {
        setPending(null);
      }
    },
    [ordered, withReauth, mutateAsync],
  );

  const addLink = (
    <ButtonLink href="/admin/pricing/rules/new">{t('add')}</ButtonLink>
  );
  const message = failure ? adminErrorMessage(failure) : null;

  const missing = query.data?.categoriesWithoutRule ?? [];
  const missingBanner =
    missing.length > 0 ? (
      <Banner variant="warning" title={t('missing.title')}>
        <p>{t('missing.text')}</p>
        <ul className={styles.missing}>
          {missing.map((category) => (
            <li key={category.id}>
              <Link href={`/admin/catalog/categories/${category.id}`}>
                {category.name[locale]}
              </Link>
            </li>
          ))}
        </ul>
      </Banner>
    ) : null;

  let body;
  if (query.error && !query.data) {
    const error = adminErrorMessage(toAdminError(query.error));
    body = (
      <Banner
        variant="error"
        title={t('list.loadFailed')}
        action={<Button onClick={retry}>{t('list.retry')}</Button>}
      >
        {tRoot(
          `${error.namespace}.${error.key}` as never,
          error.values as never,
        )}
      </Banner>
    );
  } else if (!query.data) {
    body = (
      <div role="status" aria-label={t('list.loading')}>
        <Skeleton variant="block" height="3rem" />
      </div>
    );
  } else if (query.data.items.length === 0) {
    body = (
      <>
        {missingBanner}
        <EmptyState
          title={t('empty.title')}
          text={t('empty.text')}
          action={addLink}
        />
      </>
    );
  } else {
    body = (
      <>
        {missingBanner}
        {message ? (
          <Banner variant="error">
            {tRoot(
              `${message.namespace}.${message.key}` as never,
              message.values as never,
            )}
          </Banner>
        ) : null}
        {RULE_GROUPS.map((group) => (
          <RuleGroup
            key={group}
            group={group}
            sortable={SORTABLE_GROUPS.has(group)}
            rules={grouped[group]}
            targetOf={targetOf}
            onReorder={onReorder}
            disabled={pending !== null}
          />
        ))}
      </>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {addLink}
      </div>
      {body}
    </div>
  );
}
