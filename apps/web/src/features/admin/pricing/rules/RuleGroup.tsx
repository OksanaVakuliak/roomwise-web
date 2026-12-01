'use client';

import type { Announcements, UniqueIdentifier } from '@dnd-kit/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { SectionHeader, SortableList, StatusBadge } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import type { AdminRule } from '@/lib/admin-api/rules';
import styles from './RuleList.module.css';
import type { RuleGroupKey } from './rule-values';

export type RuleGroupProps = {
  group: RuleGroupKey;
  sortable: boolean;
  rules: AdminRule[];
  targetOf: (rule: AdminRule) => string;
  onReorder: (group: RuleGroupKey, next: AdminRule[]) => void;
  disabled: boolean;
};

const getKey = (rule: AdminRule) => rule.id;

export function RuleGroup({
  group,
  sortable,
  rules,
  targetOf,
  onReorder,
  disabled,
}: RuleGroupProps) {
  const t = useTranslations('AdminRules');
  const locale = useLocale() as 'en' | 'uk';
  const headingId = `rules-${group}`;

  const nameOf = useCallback(
    (id: UniqueIdentifier) =>
      rules.find((rule) => rule.id === String(id))?.name[locale] ?? '',
    [rules, locale],
  );
  const positionOf = useCallback(
    (id: UniqueIdentifier) =>
      rules.findIndex((rule) => rule.id === String(id)) + 1,
    [rules],
  );
  const total = rules.length;
  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) =>
        t('list.pickedUp', {
          name: nameOf(active.id),
          position: positionOf(active.id),
          total,
        }),
      onDragOver: ({ active, over }) =>
        over
          ? t('list.movedOver', {
              name: nameOf(active.id),
              position: positionOf(over.id),
              total,
            })
          : undefined,
      onDragEnd: ({ active, over }) =>
        t('list.dropped', {
          name: nameOf(active.id),
          position: positionOf(over ? over.id : active.id),
          total,
        }),
      onDragCancel: ({ active }) =>
        t('list.cancelled', { name: nameOf(active.id) }),
    }),
    [t, nameOf, positionOf, total],
  );

  const renderItem = useCallback(
    (rule: AdminRule) => (
      <div className={styles.row}>
        <Link
          className={styles.rowName}
          href={`/admin/pricing/rules/${rule.id}`}
        >
          {rule.name[locale]}
        </Link>
        <span className={styles.target}>{targetOf(rule)}</span>
        {rule.orphaned ? (
          <StatusBadge status="REJECTED" label={t('list.orphaned')} />
        ) : null}
      </div>
    ),
    [locale, targetOf, t],
  );
  const dragLabel = useCallback(
    (rule: AdminRule) => t('list.drag', { name: rule.name[locale] }),
    [t, locale],
  );
  const moveUpLabel = useCallback(
    (rule: AdminRule) => t('list.moveUp', { name: rule.name[locale] }),
    [t, locale],
  );
  const moveDownLabel = useCallback(
    (rule: AdminRule) => t('list.moveDown', { name: rule.name[locale] }),
    [t, locale],
  );
  const isDisabled = useCallback(() => disabled, [disabled]);
  const handleReorder = useCallback(
    (next: AdminRule[]) => onReorder(group, next),
    [onReorder, group],
  );

  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <SectionHeader id={headingId} title={t(`groups.${group}`)} />
      {rules.length === 0 ? (
        <p>{t('list.groupEmpty')}</p>
      ) : sortable ? (
        <SortableList
          items={rules}
          getKey={getKey}
          renderItem={renderItem}
          onReorder={handleReorder}
          label={t(`groups.${group}`)}
          dragLabel={dragLabel}
          moveUpLabel={moveUpLabel}
          moveDownLabel={moveDownLabel}
          announcements={announcements}
          screenReaderInstructions={t('list.instructions')}
          isDisabled={isDisabled}
        />
      ) : (
        <ul className={styles.plain} aria-label={t(`groups.${group}`)}>
          {rules.map((rule) => (
            <li key={rule.id} className={styles.plainItem}>
              {renderItem(rule)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
