'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import {
  Banner,
  Button,
  ButtonLink,
  ConfirmDialog,
  DisabledReason,
  KeyValueGrid,
  type KeyValueItem,
  Link,
  PageTitle,
  Price,
  SectionHeader,
  StatusBadge,
} from '@/components/ui';
import { calculationPath } from '@/config/routes';
import { useAdminSession, useCan } from '@/features/admin/session';
import { useRouter } from '@/i18n/navigation';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import { type AdminLead, useDeleteLead } from '@/lib/admin-api/leads';
import { toast } from '@/lib/toast';
import styles from './LeadDetail.module.css';
import { LeadNotes } from './LeadNotes';
import { LeadStatusChange } from './LeadStatusChange';
import type { LeadFailure } from './lead-failure';

const LIST_HREF = '/admin/leads';

type LeadViewProps = { lead: AdminLead };

export function LeadView({ lead }: LeadViewProps) {
  const t = useTranslations('AdminLeads.detail');
  const tStatus = useTranslations('Admin.status');
  const tRoot = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const can = useCan('lead-delete');
  const { withReauth } = useAdminSession();
  const { mutateAsync, isPending } = useDeleteLead();
  const [failure, setFailure] = useState<LeadFailure | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { id, locale: leadLocale } = lead;

  const dateTime = (value: string) =>
    format.dateTime(new Date(value), {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  const askDelete = useCallback(() => setConfirming(true), []);
  const cancelDelete = useCallback(() => setConfirming(false), []);
  const confirmDelete = useCallback(async () => {
    setConfirming(false);
    setFailure(null);
    try {
      await withReauth(() => mutateAsync(id));
      toast.success(t('delete.done'));
      router.push(LIST_HREF);
    } catch (error) {
      setFailure({ title: t('delete.failed'), error: toAdminError(error) });
    }
  }, [withReauth, mutateAsync, id, router, t]);

  const contacts: KeyValueItem[] = [
    { key: 'name', label: t('fields.name'), value: lead.name },
    {
      key: 'phone',
      label: t('fields.phone'),
      value: lead.masked ? (
        lead.phone
      ) : (
        <Link href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}>
          {lead.phone}
        </Link>
      ),
    },
    {
      key: 'email',
      label: t('fields.email'),
      value:
        lead.email === null ? (
          t('fields.noEmail')
        ) : lead.masked ? (
          lead.email
        ) : (
          <Link href={`mailto:${lead.email}`}>{lead.email}</Link>
        ),
    },
    {
      key: 'language',
      label: t('fields.language'),
      value: t(`languages.${leadLocale}`),
    },
    {
      key: 'created',
      label: t('fields.created'),
      value: dateTime(lead.createdAt),
    },
    {
      key: 'total',
      label: t('fields.total'),
      value: (
        <Price cents={lead.totalUsdCents} currency="USD" locale={locale} />
      ),
    },
  ];

  const message = failure ? adminErrorMessage(failure.error) : null;
  const expired = lead.calculation.expired;

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <PageTitle>{t('title', { number: lead.number })}</PageTitle>
        <StatusBadge status={lead.status} label={tStatus(lead.status)} />
      </div>
      <div className={styles.actions}>
        <ButtonLink kind="outline" href={LIST_HREF}>
          {t('back')}
        </ButtonLink>
      </div>
      {failure && message ? (
        <Banner variant="error" title={failure.title}>
          {tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          )}
        </Banner>
      ) : null}
      <div className={styles.columns}>
        <div className={styles.column}>
          <section className={styles.section}>
            <SectionHeader title={t('sections.contacts')} />
            <KeyValueGrid items={contacts} />
          </section>
          <section className={styles.section}>
            <SectionHeader title={t('sections.consent')} />
            <p className={styles.text}>
              {lead.consentText ?? t('consent.noText')}
            </p>
            <p className={styles.muted}>
              {t('consent.givenAt', { date: dateTime(lead.consentAt) })}
            </p>
          </section>
          <section className={styles.section}>
            <SectionHeader title={t('sections.comment')} />
            {lead.comment ? (
              <p className={styles.text}>{lead.comment}</p>
            ) : (
              <p className={styles.muted}>
                {lead.masked ? t('comment.hiddenInDemo') : t('comment.empty')}
              </p>
            )}
          </section>
          {lead.risks.length > 0 ? (
            <section className={styles.section}>
              <SectionHeader title={t('sections.risks')} />
              <ul className={styles.list}>
                {lead.risks.map((risk) => (
                  <li
                    key={`${risk.roomClientId}-${risk.surface}-${risk.categoryId}-${risk.number}-${risk.ruleId}`}
                    className={styles.entry}
                  >
                    <span className={styles.entryMeta}>
                      {risk.roomName}
                      {' · '}
                      {t('risks.note', { number: risk.number })}
                    </span>
                    <span className={styles.text}>{risk.title[locale]}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className={styles.section}>
            <SectionHeader title={t('sections.calculation')} />
            {expired ? (
              <Banner variant="warning">
                {t('calculation.expired', {
                  date: dateTime(lead.calculation.expiresAt),
                })}
              </Banner>
            ) : (
              <p className={styles.muted}>
                {t('calculation.validUntil', {
                  date: dateTime(lead.calculation.expiresAt),
                })}
              </p>
            )}
            {lead.expiredAtSubmission ? (
              <p className={styles.muted}>
                {t('calculation.expiredAtSubmission')}
              </p>
            ) : null}
            <Link
              href={calculationPath(
                lead.calculation.publicId,
                lead.calculation.number,
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('calculation.open', { version: lead.calculation.number })}
            </Link>
          </section>
        </div>
        <div className={styles.column}>
          <section className={styles.section}>
            <SectionHeader title={t('sections.status')} />
            <LeadStatusChange
              key={lead.revision}
              lead={lead}
              onFailure={setFailure}
            />
          </section>
          <section className={styles.section}>
            <SectionHeader title={t('sections.history')} />
            <ul className={styles.list}>
              {lead.statusHistory.map((entry) => (
                <li
                  key={`${entry.changedAt}-${entry.fromStatus}-${entry.toStatus}`}
                  className={styles.entry}
                >
                  <span className={styles.entryMeta}>
                    {entry.fromStatus === null ? (
                      t('history.created')
                    ) : (
                      <StatusBadge
                        status={entry.fromStatus}
                        label={tStatus(entry.fromStatus)}
                      />
                    )}
                    {' → '}
                    <StatusBadge
                      status={entry.toStatus}
                      label={tStatus(entry.toStatus)}
                    />
                  </span>
                  <span className={styles.entryMeta}>
                    {entry.changedBy?.login ?? t('history.system')}
                    {' · '}
                    {dateTime(entry.changedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className={styles.section}>
            <SectionHeader title={t('sections.notes')} />
            <LeadNotes lead={lead} onFailure={setFailure} />
          </section>
          <section className={styles.section}>
            <SectionHeader title={t('sections.delete')} />
            <div className={styles.actions}>
              {can.allowed ? (
                <Button
                  kind="outline"
                  loading={isPending}
                  loadingLabel={t('delete.deleting')}
                  onClick={askDelete}
                >
                  {t('delete.button')}
                </Button>
              ) : (
                <DisabledReason reason={can.reason}>
                  <Button kind="outline">{t('delete.button')}</Button>
                </DisabledReason>
              )}
            </div>
          </section>
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('delete.dialog.title')}
        description={t('delete.dialog.description', { number: lead.number })}
        confirmLabel={t('delete.dialog.confirm')}
        cancelLabel={t('delete.dialog.cancel')}
        closeLabel={t('delete.dialog.close')}
        tone="danger"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
