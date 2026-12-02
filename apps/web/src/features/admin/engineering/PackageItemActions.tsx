'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button, Toggle } from '@/components/ui';
import type { AdminPackageItem } from '@/lib/admin-api/engineering';
import styles from './PackageItems.module.css';

type PackageItemActionsProps = {
  item: AdminPackageItem;
  name: string;
  busy: boolean;
  onEdit: (item: AdminPackageItem) => void;
  onDelete: (item: AdminPackageItem) => void;
  onToggle: (item: AdminPackageItem, active: boolean) => void;
};

export function PackageItemActions({
  item,
  name,
  busy,
  onEdit,
  onDelete,
  onToggle,
}: PackageItemActionsProps) {
  const t = useTranslations('AdminEngineering');
  const handleEdit = useCallback(() => onEdit(item), [onEdit, item]);
  const handleDelete = useCallback(() => onDelete(item), [onDelete, item]);
  const handleToggle = useCallback(
    (active: boolean) => onToggle(item, active),
    [onToggle, item],
  );

  return (
    <div className={styles.actions}>
      <Toggle
        label={t('activeToggle', { name })}
        checked={item.status === 'PUBLISHED'}
        disabled={busy}
        onCheckedChange={handleToggle}
      />
      <Button kind="outline" disabled={busy} onClick={handleEdit}>
        {t('edit', { name })}
      </Button>
      <Button kind="heat" disabled={busy} onClick={handleDelete}>
        {t('delete', { name })}
      </Button>
    </div>
  );
}
