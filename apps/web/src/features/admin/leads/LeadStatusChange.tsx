'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useState } from 'react';
import { Button, DisabledReason, Select } from '@/components/ui';
import { useSaveToast } from '@/features/admin/forms';
import { useAdminSession, useCan } from '@/features/admin/session';
import { toAdminError } from '@/lib/admin-api/errors';
import {
  type AdminLead,
  type LeadStatus,
  useChangeLeadStatus,
} from '@/lib/admin-api/leads';
import styles from './LeadDetail.module.css';
import type { ReportFailure } from './lead-failure';

const STATUSES = ['NEW', 'IN_PROGRESS', 'DONE', 'REJECTED', 'SPAM'] as const;

type LeadStatusChangeProps = { lead: AdminLead; onFailure: ReportFailure };

export function LeadStatusChange({ lead, onFailure }: LeadStatusChangeProps) {
  const t = useTranslations('AdminLeads.detail.status');
  const tStatus = useTranslations('Admin.status');
  const locale = useLocale() as 'en' | 'uk';
  const can = useCan('lead-status');
  const notify = useSaveToast();
  const { withReauth } = useAdminSession();
  const { mutateAsync, isPending } = useChangeLeadStatus();
  const [selected, setSelected] = useState<LeadStatus>(lead.status);
  const { id, revision } = lead;

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setSelected(event.target.value as LeadStatus),
    [],
  );

  const handleApply = useCallback(async () => {
    onFailure(null);
    try {
      await withReauth(() =>
        mutateAsync({ id, lang: locale, body: { status: selected, revision } }),
      );
      notify();
    } catch (error) {
      onFailure({ title: t('failed'), error: toAdminError(error) });
    }
  }, [
    onFailure,
    withReauth,
    mutateAsync,
    id,
    locale,
    selected,
    revision,
    notify,
    t,
  ]);

  const apply = (
    <Button
      kind="fill"
      loading={isPending}
      loadingLabel={t('applying')}
      disabled={selected === lead.status}
      onClick={handleApply}
    >
      {t('apply')}
    </Button>
  );

  return (
    <div className={styles.row}>
      <Select
        label={t('label')}
        value={selected}
        disabled={!can.allowed || isPending}
        onChange={handleChange}
      >
        {STATUSES.map((value) => (
          <option key={value} value={value}>
            {tStatus(value)}
          </option>
        ))}
      </Select>
      {can.allowed ? (
        apply
      ) : (
        <DisabledReason reason={can.reason}>
          <Button kind="fill">{t('apply')}</Button>
        </DisabledReason>
      )}
    </div>
  );
}
