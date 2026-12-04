'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useState } from 'react';
import { Button, DisabledReason, TextArea } from '@/components/ui';
import { useSaveToast } from '@/features/admin/forms';
import { useAdminSession, useCan } from '@/features/admin/session';
import { toAdminError } from '@/lib/admin-api/errors';
import { type AdminLead, useAddLeadNote } from '@/lib/admin-api/leads';
import styles from './LeadDetail.module.css';
import type { ReportFailure } from './lead-failure';

const NOTE_MAX = 2000;

type LeadNotesProps = { lead: AdminLead; onFailure: ReportFailure };

export function LeadNotes({ lead, onFailure }: LeadNotesProps) {
  const t = useTranslations('AdminLeads.detail.notes');
  const format = useFormatter();
  const can = useCan('lead-notes');
  const notify = useSaveToast();
  const { withReauth } = useAdminSession();
  const { mutateAsync, isPending } = useAddLeadNote();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const { id } = lead;

  const handleText = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setInvalid(false);
    setText(event.target.value);
  }, []);

  const handleAdd = useCallback(async () => {
    const trimmed = text.trim();
    if (trimmed === '') {
      setInvalid(true);
      return;
    }
    onFailure(null);
    try {
      await withReauth(() => mutateAsync({ id, body: { text: trimmed } }));
      setText('');
      notify();
    } catch (error) {
      onFailure({ title: t('failed'), error: toAdminError(error) });
    }
  }, [text, onFailure, withReauth, mutateAsync, id, notify, t]);

  const add = (
    <Button
      kind="fill"
      loading={isPending}
      loadingLabel={t('adding')}
      onClick={handleAdd}
    >
      {t('add')}
    </Button>
  );

  return (
    <div className={styles.section}>
      {lead.notes.length === 0 ? (
        <p className={styles.muted}>
          {lead.masked ? t('hiddenInDemo') : t('empty')}
        </p>
      ) : (
        <ul className={styles.list}>
          {lead.notes.map((note) => (
            <li key={note.id} className={styles.entry}>
              <p className={note.text === null ? styles.muted : styles.text}>
                {note.text ?? t('hiddenInDemo')}
              </p>
              <span className={styles.entryMeta}>
                {note.author?.login ?? t('unknownAuthor')}
                {' · '}
                {format.dateTime(new Date(note.createdAt), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <TextArea
        label={t('label')}
        value={text}
        maxLength={NOTE_MAX}
        disabled={!can.allowed || isPending}
        error={invalid ? t('required') : undefined}
        onChange={handleText}
      />
      <div className={styles.actions}>
        {can.allowed ? (
          add
        ) : (
          <DisabledReason reason={can.reason}>
            <Button kind="fill">{t('add')}</Button>
          </DisabledReason>
        )}
      </div>
    </div>
  );
}
