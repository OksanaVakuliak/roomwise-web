'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useMemo } from 'react';
import {
  type DataTableColumn,
  Link,
  PageTitle,
  Price,
  Select,
  StatusBadge,
} from '@/components/ui';
import {
  AdminList,
  type ListSchema,
  useListParams,
} from '@/features/admin/lists';
import { useRouter } from '@/i18n/navigation';
import {
  type AdminLeadRow,
  type LeadStatus,
  useLeads,
} from '@/lib/admin-api/leads';
import styles from './LeadList.module.css';

const PAGE_SIZE = 20;
const STATUSES = ['NEW', 'IN_PROGRESS', 'DONE', 'REJECTED', 'SPAM'] as const;

const schema = {
  search: true,
  filters: { status: STATUSES },
} as const satisfies ListSchema;

const getRowKey = (row: AdminLeadRow) => row.id;

export function LeadList() {
  const t = useTranslations('AdminLeads.list');
  const tStatus = useTranslations('Admin.status');
  const format = useFormatter();
  const locale = useLocale() as 'en' | 'uk';
  const router = useRouter();
  const list = useListParams(schema);
  const { setFilter } = list;
  const { q, page, filters } = list.params;
  const { status } = filters;

  const leads = useLeads({
    q: q || undefined,
    status: status as LeadStatus | undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const { refetch } = leads;

  const columns = useMemo<DataTableColumn<AdminLeadRow>[]>(
    () => [
      {
        key: 'number',
        header: t('columns.number'),
        rowHeader: true,
        cell: (row) => (
          <Link href={`/admin/leads/${row.id}`} className={styles.number}>
            {t('number', { number: row.number })}
          </Link>
        ),
      },
      {
        key: 'date',
        header: t('columns.date'),
        cell: (row) =>
          format.dateTime(new Date(row.createdAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
      },
      { key: 'name', header: t('columns.name'), cell: (row) => row.name },
      { key: 'phone', header: t('columns.phone'), cell: (row) => row.phone },
      {
        key: 'total',
        header: t('columns.total'),
        numeric: true,
        cell: (row) => (
          <Price cents={row.totalUsdCents} currency="USD" locale={locale} />
        ),
      },
      {
        key: 'status',
        header: t('columns.status'),
        cell: (row) => (
          <StatusBadge status={row.status} label={tStatus(row.status)} />
        ),
      },
    ],
    [t, tStatus, format, locale],
  );

  const handleStatus = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setFilter('status', event.target.value),
    [setFilter],
  );
  const handleRowClick = useCallback(
    (row: AdminLeadRow) => router.push(`/admin/leads/${row.id}`),
    [router],
  );
  const handleRefetch = useCallback(() => {
    void refetch();
  }, [refetch]);

  const filterControls = (
    <Select
      label={t('filters.status')}
      value={status ?? ''}
      onChange={handleStatus}
    >
      <option value="">{t('filters.allStatuses')}</option>
      {STATUSES.map((value) => (
        <option key={value} value={value}>
          {tStatus(value)}
        </option>
      ))}
    </Select>
  );

  return (
    <div className={styles.root}>
      <PageTitle>{t('title')}</PageTitle>
      <AdminList
        list={list}
        caption={t('caption')}
        columns={columns}
        getRowKey={getRowKey}
        rows={leads.data?.items ?? []}
        total={leads.data?.total ?? 0}
        pageSize={PAGE_SIZE}
        isLoading={leads.isPending}
        error={leads.error}
        refetch={handleRefetch}
        empty={{ title: t('empty.title'), text: t('empty.text') }}
        filters={filterControls}
        searchLabel={t('search')}
        onRowClick={handleRowClick}
      />
    </div>
  );
}
