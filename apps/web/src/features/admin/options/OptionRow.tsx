'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';
import { StatusBadge } from '@/components/ui';
import type { AdminOption } from '@/lib/admin-api/options';
import { OptionActions } from './OptionActions';
import { isPerRoom } from './OptionForm/option-values';
import styles from './Options.module.css';

type OptionRowProps = {
  option: AdminOption;
  busy: boolean;
  onEdit: (option: AdminOption) => void;
  onDelete: (option: AdminOption) => void;
  onToggle: (option: AdminOption, active: boolean) => void;
};

export function OptionRow({
  option,
  busy,
  onEdit,
  onDelete,
  onToggle,
}: OptionRowProps) {
  const t = useTranslations('AdminOptions');
  const tStatus = useTranslations('Admin.status');
  const format = useFormatter();
  const locale = useLocale() as 'en' | 'uk';
  const generated = useId();
  const name = option.name[locale] || option.name.en;
  const description = option.description[locale] || option.description.en;
  const noteId = option.code === null ? undefined : `${generated}-note`;

  return (
    <div className={styles.row}>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        {description ? (
          <span className={styles.description}>{description}</span>
        ) : null}
        <div className={styles.meta}>
          <StatusBadge status={option.status} label={tStatus(option.status)} />
          <span>
            {option.priceCents === null
              ? t('byCoefficients')
              : format.number(option.priceCents / 100, {
                  style: 'currency',
                  currency: 'USD',
                })}
            {' · '}
            {t(`units.${option.unit}`)}
          </span>
          <span>
            {isPerRoom(option.unit) ? t('applies.room') : t('applies.project')}
          </span>
          <span>
            {t('updatedOn', {
              date: format.dateTime(new Date(option.updatedAt), {
                dateStyle: 'medium',
              }),
            })}
          </span>
        </div>
        {noteId ? (
          <span id={noteId} className={styles.note}>
            {t('protectedNote')}
          </span>
        ) : null}
      </div>
      <OptionActions
        option={option}
        name={name}
        busy={busy}
        noteId={noteId}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggle={onToggle}
      />
    </div>
  );
}
