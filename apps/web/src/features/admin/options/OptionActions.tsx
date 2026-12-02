'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { IconButton, Toggle } from '@/components/ui';
import type { AdminOption } from '@/lib/admin-api/options';
import styles from './Options.module.css';

type OptionActionsProps = {
  option: AdminOption;
  name: string;
  busy: boolean;
  noteId: string | undefined;
  onEdit: (option: AdminOption) => void;
  onDelete: (option: AdminOption) => void;
  onToggle: (option: AdminOption, active: boolean) => void;
};

export function OptionActions({
  option,
  name,
  busy,
  noteId,
  onEdit,
  onDelete,
  onToggle,
}: OptionActionsProps) {
  const t = useTranslations('AdminOptions');
  const handleEdit = useCallback(() => onEdit(option), [onEdit, option]);
  const handleDelete = useCallback(() => onDelete(option), [onDelete, option]);
  const handleToggle = useCallback(
    (active: boolean) => onToggle(option, active),
    [onToggle, option],
  );
  const published = option.status === 'PUBLISHED';
  const locked = noteId !== undefined;

  return (
    <div className={styles.actions}>
      <Toggle
        label={t('activeToggle', { name })}
        checked={published}
        disabled={busy || (locked && published)}
        aria-describedby={locked && published ? noteId : undefined}
        onCheckedChange={handleToggle}
      />
      <IconButton
        icon="edit"
        label={t('edit', { name })}
        disabled={busy}
        onClick={handleEdit}
      />
      <IconButton
        icon="trash"
        label={t('delete', { name })}
        disabled={busy || locked}
        aria-describedby={noteId}
        onClick={handleDelete}
      />
    </div>
  );
}
