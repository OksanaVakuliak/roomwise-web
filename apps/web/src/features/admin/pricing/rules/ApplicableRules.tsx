'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';
import { Banner, SectionHeader } from '@/components/ui';
import { Link } from '@/i18n/navigation';
import { useMaterialTypes } from '@/lib/admin-api/catalog';
import { useRules } from '@/lib/admin-api/rules';
import styles from './ApplicableRules.module.css';

export type ApplicableRulesProps = { categoryId: string };

const ruleHref = (id: string) => `/admin/pricing/rules/${id}`;

export function ApplicableRules({ categoryId }: ApplicableRulesProps) {
  const t = useTranslations('AdminRules.applicable');
  const locale = useLocale() as 'en' | 'uk';
  const headingId = useId();
  const rules = useRules();
  const materialTypes = useMaterialTypes();

  const rows = useMemo(() => {
    const own = (rules.data?.items ?? []).filter(
      (rule) =>
        !rule.orphaned &&
        rule.categoryId === categoryId &&
        (rule.level === 'CATEGORY' || rule.level === 'MATERIAL_TYPE'),
    );
    const nameOf = (id: string | null) =>
      materialTypes.data?.find((type) => type.id === id)?.name[locale] ?? '';
    return own.map((rule) => ({
      id: rule.id,
      level: rule.level,
      name: rule.name[locale],
      scope:
        rule.level === 'CATEGORY'
          ? t('categoryScope')
          : t('materialScope', { name: nameOf(rule.materialTypeId) }),
    }));
  }, [rules.data, materialTypes.data, categoryId, locale, t]);

  const hasCategoryRule = rows.some((row) => row.level === 'CATEGORY');

  if (!rules.data) return null;

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <SectionHeader id={headingId} title={t('title')} />
      {hasCategoryRule ? null : (
        <Banner variant="warning">{t('missing')}</Banner>
      )}
      {rows.length > 0 ? (
        <ul className={styles.list}>
          {rows.map((row) => (
            <li key={row.id} className={styles.item}>
              <Link href={ruleHref(row.id)}>{row.name}</Link>
              <span className={styles.scope}>{row.scope}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
