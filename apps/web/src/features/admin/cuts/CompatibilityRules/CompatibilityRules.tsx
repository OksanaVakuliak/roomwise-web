'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  Link,
  PageTitle,
  Skeleton,
  SortableList,
  StatusBadge,
  Toggle,
} from '@/components/ui';
import { useAdminSession } from '@/features/admin/session';
import {
  type AdminCompatibilityRule,
  useCompatibilityRules,
  useReorderCompatibilityRules,
  useUpdateCompatibilityRule,
} from '@/lib/admin-api/cuts';
import {
  type AdminError,
  adminErrorMessage,
  toAdminError,
} from '@/lib/admin-api/errors';
import styles from './CompatibilityRules.module.css';

const getKey = (rule: AdminCompatibilityRule) => rule.id;
const bySortOrder = (a: AdminCompatibilityRule, b: AdminCompatibilityRule) =>
  a.sortOrder - b.sortOrder;

type Failure = { title: string; error: AdminError };

type RuleToggleProps = {
  rule: AdminCompatibilityRule;
  label: string;
  disabled: boolean;
  onToggle: (rule: AdminCompatibilityRule, enabled: boolean) => void;
};

function RuleToggle({ rule, label, disabled, onToggle }: RuleToggleProps) {
  const onChange = useCallback(
    (enabled: boolean) => onToggle(rule, enabled),
    [onToggle, rule],
  );
  return (
    <Toggle
      label={label}
      checked={rule.enabled}
      disabled={disabled}
      onCheckedChange={onChange}
    />
  );
}

export function CompatibilityRules() {
  const t = useTranslations('AdminCuts.compatibility.list');
  const cuts = useTranslations('AdminCuts');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const query = useCompatibilityRules();
  const reorder = useReorderCompatibilityRules();
  const update = useUpdateCompatibilityRule();
  const { withReauth } = useAdminSession();
  const [pending, setPending] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { refetch } = query;
  const { mutateAsync: reorderAsync } = reorder;
  const { mutateAsync: updateAsync } = update;
  const retry = useCallback(() => void refetch(), [refetch]);

  const ordered = useMemo(() => {
    const items = [...(query.data ?? [])].sort(bySortOrder);
    if (!pending) return items;
    const byId = new Map(items.map((rule) => [rule.id, rule]));
    return pending.flatMap((id) => byId.get(id) ?? []);
  }, [query.data, pending]);

  const nameOf = useCallback(
    (rule: AdminCompatibilityRule) =>
      rule.message[locale].title || rule.message.en.title || rule.key,
    [locale],
  );
  const labelOf = useCallback(
    (id: UniqueIdentifier) => {
      const rule = ordered.find((item) => item.id === String(id));
      return rule ? nameOf(rule) : '';
    },
    [ordered, nameOf],
  );
  const positionOf = useCallback(
    (id: UniqueIdentifier) =>
      ordered.findIndex((item) => item.id === String(id)) + 1,
    [ordered],
  );
  const total = ordered.length;
  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) =>
        t('pickedUp', {
          name: labelOf(active.id),
          position: positionOf(active.id),
          total,
        }),
      onDragOver: ({ active, over }) =>
        over
          ? t('movedOver', {
              name: labelOf(active.id),
              position: positionOf(over.id),
              total,
            })
          : undefined,
      onDragEnd: ({ active, over }) =>
        t('dropped', {
          name: labelOf(active.id),
          position: positionOf(over ? over.id : active.id),
          total,
        }),
      onDragCancel: ({ active }) =>
        t('cancelled', { name: labelOf(active.id) }),
    }),
    [t, labelOf, positionOf, total],
  );

  const onReorder = useCallback(
    async (next: AdminCompatibilityRule[]) => {
      const ids = next.map((rule) => rule.id);
      setFailure(null);
      setPending(ids);
      try {
        await withReauth(() => reorderAsync({ ids }));
      } catch (error) {
        setFailure({ title: t('reorderFailed'), error: toAdminError(error) });
        void refetch();
      } finally {
        setPending(null);
      }
    },
    [withReauth, reorderAsync, refetch, t],
  );

  const onToggle = useCallback(
    async (rule: AdminCompatibilityRule, enabled: boolean) => {
      setFailure(null);
      setBusy(true);
      try {
        await withReauth(() =>
          updateAsync({
            id: rule.id,
            body: { enabled, revision: rule.revision },
          }),
        );
      } catch (error) {
        setFailure({ title: t('toggleFailed'), error: toAdminError(error) });
        void refetch();
      } finally {
        setBusy(false);
      }
    },
    [withReauth, updateAsync, refetch, t],
  );

  const renderItem = useCallback(
    (rule: AdminCompatibilityRule) => (
      <div className={styles.row}>
        <div className={styles.info}>
          <Link
            href={`/admin/cuts/compatibility-rules/${rule.id}`}
            className={styles.name}
          >
            {nameOf(rule)}
          </Link>
          <span className={styles.key}>{rule.key}</span>
          <span className={styles.meta}>
            <span>{cuts(`severities.${rule.severity}`)}</span>
            <span aria-hidden="true">·</span>
            <span>{cuts(`surfaces.${rule.subject.surface}`)}</span>
            {rule.enabled ? null : (
              <StatusBadge status="ARCHIVED" label={t('disabled')} />
            )}
          </span>
        </div>
        <RuleToggle
          rule={rule}
          label={t('toggle', { name: nameOf(rule) })}
          disabled={busy}
          onToggle={onToggle}
        />
      </div>
    ),
    [nameOf, cuts, t, busy, onToggle],
  );
  const dragLabel = useCallback(
    (rule: AdminCompatibilityRule) => t('drag', { name: nameOf(rule) }),
    [t, nameOf],
  );
  const moveUpLabel = useCallback(
    (rule: AdminCompatibilityRule) => t('moveUp', { name: nameOf(rule) }),
    [t, nameOf],
  );
  const moveDownLabel = useCallback(
    (rule: AdminCompatibilityRule) => t('moveDown', { name: nameOf(rule) }),
    [t, nameOf],
  );
  const isDisabled = useCallback(
    () => pending !== null || busy,
    [pending, busy],
  );

  const newRule = (
    <ButtonLink href="/admin/cuts/compatibility-rules/new">
      {t('new')}
    </ButtonLink>
  );
  const message = failure ? adminErrorMessage(failure.error) : null;

  let body;
  if (query.error && !query.data) {
    const error = adminErrorMessage(toAdminError(query.error));
    body = (
      <Banner
        variant="error"
        title={t('loadFailed')}
        action={<Button onClick={retry}>{t('retry')}</Button>}
      >
        {tRoot(
          `${error.namespace}.${error.key}` as never,
          error.values as never,
        )}
      </Banner>
    );
  } else if (!query.data) {
    body = (
      <div role="status" aria-label={t('loading')}>
        <Skeleton variant="block" height="3rem" />
      </div>
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        title={t('emptyTitle')}
        headingLevel={2}
        text={t('emptyText')}
        action={newRule}
      />
    );
  } else {
    body = (
      <>
        {failure && message ? (
          <Banner variant="error" title={failure.title}>
            {tRoot(
              `${message.namespace}.${message.key}` as never,
              message.values as never,
            )}
          </Banner>
        ) : null}
        <SortableList
          items={ordered}
          getKey={getKey}
          renderItem={renderItem}
          onReorder={onReorder}
          label={t('title')}
          dragLabel={dragLabel}
          moveUpLabel={moveUpLabel}
          moveDownLabel={moveDownLabel}
          announcements={announcements}
          screenReaderInstructions={t('instructions')}
          isDisabled={isDisabled}
        />
      </>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {newRule}
      </div>
      {body}
    </div>
  );
}
