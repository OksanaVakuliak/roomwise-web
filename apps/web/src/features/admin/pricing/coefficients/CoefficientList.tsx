'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, Fragment, useCallback, useMemo } from 'react';
import {
  ButtonLink,
  type DataTableColumn,
  Link,
  PageTitle,
  Select,
} from '@/components/ui';
import {
  AdminList,
  type ListSchema,
  useListParams,
} from '@/features/admin/lists';
import { useRouter } from '@/i18n/navigation';
import {
  type AdminCoefficient,
  type CoefficientGroup,
  useCoefficients,
} from '@/lib/admin-api/coefficients';
import styles from './CoefficientList.module.css';
import { GROUPS } from './coefficient-values';

const PAGE_SIZE = 20;

const schema = {
  search: true,
  filters: { group: GROUPS },
  sortKeys: ['name', 'key', 'value', 'usage'],
  defaultSort: { key: 'name', dir: 'asc' },
} as const satisfies ListSchema;

const coefficientHref = (id: string) => `/admin/pricing/coefficients/${id}`;

const keyParts = (key: string) =>
  key.split(/(?<=_)/).map((part, index, parts) => (
    <Fragment key={parts.slice(0, index + 1).join('')}>
      {part}
      {part.endsWith('_') ? <wbr /> : null}
    </Fragment>
  ));

const usageCount = (row: AdminCoefficient) =>
  row.usedBy.length + row.usedByOptions.length;

export function CoefficientList() {
  const t = useTranslations('AdminCoefficients');
  const locale = useLocale() as 'en' | 'uk';
  const format = useFormatter();
  const router = useRouter();
  const list = useListParams(schema);
  const { params, setFilter } = list;
  const query = useCoefficients(params.filters.group as CoefficientGroup);

  const rows = useMemo(() => {
    const needle = params.q.trim().toLowerCase();
    const filtered = (query.data ?? []).filter(
      (coefficient) =>
        !needle ||
        `${coefficient.key} ${coefficient.name.en} ${coefficient.name.uk}`
          .toLowerCase()
          .includes(needle),
    );
    const sort = params.sort ?? schema.defaultSort;
    const factor = sort.dir === 'asc' ? 1 : -1;
    const compare = (a: AdminCoefficient, b: AdminCoefficient) => {
      switch (sort.key) {
        case 'key':
          return a.key.localeCompare(b.key);
        case 'value':
          return a.value - b.value;
        case 'usage':
          return usageCount(a) - usageCount(b);
        default:
          return a.name[locale].localeCompare(b.name[locale], locale);
      }
    };
    return [...filtered].sort((a, b) => factor * compare(a, b));
  }, [query.data, params.q, params.sort, locale]);

  const pageRows = useMemo(
    () => rows.slice((params.page - 1) * PAGE_SIZE, params.page * PAGE_SIZE),
    [rows, params.page],
  );

  const columns = useMemo<DataTableColumn<AdminCoefficient>[]>(
    () => [
      {
        key: 'name',
        header: t('columns.name'),
        rowHeader: true,
        sortable: true,
        cell: (row) => (
          <Link href={coefficientHref(row.id)}>{row.name[locale]}</Link>
        ),
      },
      {
        key: 'key',
        header: t('columns.key'),
        sortable: true,
        cell: (row) => <span className={styles.key}>{keyParts(row.key)}</span>,
      },
      {
        key: 'value',
        header: t('columns.value'),
        numeric: true,
        sortable: true,
        cell: (row) => format.number(row.value, { maximumFractionDigits: 4 }),
      },
      {
        key: 'unit',
        header: t('columns.unit'),
        cell: (row) => row.unit[locale],
      },
      {
        key: 'group',
        header: t('columns.group'),
        cell: (row) => t(`groups.${row.group}`),
      },
      {
        key: 'usage',
        header: t('columns.usage'),
        numeric: true,
        sortable: true,
        cell: usageCount,
      },
    ],
    [t, locale, format],
  );

  const getRowKey = useCallback((row: AdminCoefficient) => row.id, []);
  const onRowClick = useCallback(
    (row: AdminCoefficient) => router.push(coefficientHref(row.id)),
    [router],
  );
  const refetch = useCallback(() => void query.refetch(), [query]);
  const onGroupChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setFilter('group', event.target.value),
    [setFilter],
  );

  const addLink = (
    <ButtonLink href="/admin/pricing/coefficients/new">{t('add')}</ButtonLink>
  );

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title')}</PageTitle>
        {addLink}
      </div>
      <AdminList
        list={list}
        caption={t('caption')}
        searchLabel={t('search')}
        columns={columns}
        getRowKey={getRowKey}
        rows={pageRows}
        total={rows.length}
        pageSize={PAGE_SIZE}
        isLoading={query.isPending}
        error={query.error}
        refetch={refetch}
        empty={{
          title: t('empty.title'),
          text: t('empty.text'),
          action: addLink,
        }}
        onRowClick={onRowClick}
        filters={
          <Select
            label={t('groupFilter')}
            value={params.filters.group ?? ''}
            onChange={onGroupChange}
          >
            <option value="">{t('allGroups')}</option>
            {GROUPS.map((item) => (
              <option key={item} value={item}>
                {t(`groups.${item}`)}
              </option>
            ))}
          </Select>
        }
      />
    </div>
  );
}
