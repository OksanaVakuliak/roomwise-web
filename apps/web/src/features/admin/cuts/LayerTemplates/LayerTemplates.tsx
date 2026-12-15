'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useMemo, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  EmptyState,
  Link,
  PageTitle,
  SectionHeader,
  Select,
  Skeleton,
  StatusBadge,
} from '@/components/ui';
import { useCategories, useMaterialTypes } from '@/lib/admin-api/catalog';
import {
  type AdminLayerTemplate,
  type LayerTemplateSurface,
  useLayerTemplates,
} from '@/lib/admin-api/cuts';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import styles from './LayerTemplates.module.css';

const SURFACES: readonly LayerTemplateSurface[] = ['FLOOR', 'WALLS', 'CEILING'];

type Filter = LayerTemplateSurface | '';

export function LayerTemplates() {
  const t = useTranslations('AdminCuts.templates.list');
  const cuts = useTranslations('AdminCuts');
  const tStatus = useTranslations('Admin.status');
  const tRoot = useTranslations();
  const locale = useLocale() as 'en' | 'uk';
  const [surface, setSurface] = useState<Filter>('');
  const templates = useLayerTemplates(surface || undefined);
  const categories = useCategories();
  const materialTypes = useMaterialTypes();
  const { refetch } = templates;

  const categoryNames = useMemo(
    () =>
      new Map(
        (categories.data ?? []).map((item) => [item.id, item.name[locale]]),
      ),
    [categories.data, locale],
  );
  const materialNames = useMemo(
    () =>
      new Map(
        (materialTypes.data ?? []).map((item) => [item.id, item.name[locale]]),
      ),
    [materialTypes.data, locale],
  );

  const groups = useMemo(
    () =>
      SURFACES.map((key) => ({
        surface: key,
        items: (templates.data ?? []).filter((item) => item.surface === key),
      })).filter((group) => group.items.length > 0),
    [templates.data],
  );

  const onSurface = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setSurface(event.target.value as Filter),
    [],
  );
  const retry = useCallback(() => void refetch(), [refetch]);

  const scopeOf = (item: AdminLayerTemplate) => {
    const category = item.categoryId
      ? (categoryNames.get(item.categoryId) ?? '')
      : '';
    const material = item.materialTypeId
      ? (materialNames.get(item.materialTypeId) ?? '')
      : '';
    if (category && material) {
      return t('scope', { category, materialType: material });
    }
    if (category || material)
      return t('scopeCategory', { category: category || material });
    return t('scopeAll');
  };

  const newTemplate = (
    <ButtonLink href="/admin/cuts/layer-templates/new">{t('new')}</ButtonLink>
  );

  const body = () => {
    if (templates.error && !templates.data) {
      const message = adminErrorMessage(toAdminError(templates.error));
      return (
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
      );
    }
    if (templates.isPending) {
      return (
        <div role="status" aria-label={t('loading')}>
          <Skeleton variant="block" height="3rem" />
        </div>
      );
    }
    if (groups.length === 0) {
      return (
        <EmptyState
          title={t('emptyTitle')}
          headingLevel={2}
          text={t('emptyText')}
          action={newTemplate}
        />
      );
    }
    return groups.map((group) => (
      <section
        key={group.surface}
        className={styles.group}
        aria-labelledby={`templates-${group.surface}`}
      >
        <SectionHeader
          id={`templates-${group.surface}`}
          title={cuts(`surfaces.${group.surface}`)}
        />
        <ul className={styles.items}>
          {group.items.map((item) => (
            <li key={item.id} className={styles.item}>
              <div className={styles.itemMain}>
                <Link
                  href={`/admin/cuts/layer-templates/${item.id}`}
                  className={styles.name}
                >
                  {item.name[locale] || item.name.en}
                </Link>
                <span className={styles.meta}>
                  {scopeOf(item)} ·{' '}
                  {t('layersCount', { count: item.layers.length })}
                </span>
              </div>
              <StatusBadge status={item.status} label={tStatus(item.status)} />
            </li>
          ))}
        </ul>
      </section>
    ));
  };

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {newTemplate}
      </div>
      <div className={styles.filter}>
        <Select label={t('filterSurface')} value={surface} onChange={onSurface}>
          <option value="">{t('allSurfaces')}</option>
          {SURFACES.map((key) => (
            <option key={key} value={key}>
              {cuts(`surfaces.${key}`)}
            </option>
          ))}
        </Select>
      </div>
      {body()}
    </div>
  );
}
