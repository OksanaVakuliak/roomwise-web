'use client';

import type { CutHint, Remark as RemarkData } from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button, Remark } from '@/components/ui';
import { useCategoryProducts } from '@/lib/api/catalog';
import { cx } from '@/lib/cx';
import { useDraft } from '@/stores/draft';
import type { CutReplacement } from '../../shell/use-room-pricing';
import styles from './CutRemarks.module.css';
import { remarkDomId } from './remark-id';

export type CutRemarksProps = {
  idPrefix: string;
  roomClientId: string;
  categoryId: string;
  remarks: readonly RemarkData[];
  hints: readonly CutHint[];
  size: 'mobile' | 'desktop';
  formatDelta?: (categoryId: string, replacement: CutReplacement) => string;
  readOnly?: boolean;
};

type ReplaceActionProps = {
  roomClientId: string;
  categoryId: string;
  productId: string;
  name: string;
  delta: string;
};

function ReplaceAction({
  roomClientId,
  categoryId,
  productId,
  name,
  delta,
}: ReplaceActionProps) {
  const t = useTranslations('CutRemarks');
  const selectProduct = useDraft((state) => state.selectProduct);
  const choose = useCallback(
    () => selectProduct(roomClientId, categoryId, productId),
    [selectProduct, roomClientId, categoryId, productId],
  );
  return (
    <Button kind="outline" onClick={choose}>
      {t('replace', { name, delta })}
    </Button>
  );
}

export function CutRemarks({
  idPrefix,
  roomClientId,
  categoryId,
  remarks,
  hints,
  size,
  formatDelta,
  readOnly = false,
}: CutRemarksProps) {
  const t = useTranslations('CutRemarks');
  const locale = useLocale() as 'uk' | 'en';
  const products = useCategoryProducts(
    !readOnly && remarks.some((remark) => remark.replacement)
      ? categoryId
      : null,
  );

  if (remarks.length === 0 && hints.length === 0) {
    return null;
  }

  function actionFor(remark: RemarkData) {
    const { replacement } = remark;
    const name = products.data?.items.find(
      (item) => item.id === replacement?.productId,
    )?.name;
    if (readOnly || !formatDelta || !replacement || !name) {
      return null;
    }
    return (
      <ReplaceAction
        roomClientId={roomClientId}
        categoryId={categoryId}
        productId={replacement.productId}
        name={name}
        delta={formatDelta(categoryId, replacement)}
      />
    );
  }

  return (
    <div className={styles.root}>
      {remarks.length > 0 ? (
        <ul className={styles.list} aria-label={t('label')}>
          {remarks.map((remark) => {
            const tone = remark.severity === 'HINT' ? 'hint' : 'problem';
            return (
              <li
                key={remark.number}
                className={cx(styles.item, styles[tone])}
                data-testid="cut-remark"
                data-severity={remark.severity}
              >
                {remark.messages.map((entry, index) => {
                  const message = entry[locale];
                  return (
                    <Remark
                      key={`${remark.number}:${message.title}`}
                      id={
                        index === 0
                          ? remarkDomId(idPrefix, remark.number)
                          : undefined
                      }
                      number={remark.number}
                      size={size}
                      tone={tone}
                      title={message.title}
                      text={message.text}
                      suggestion={message.suggestion}
                      action={
                        index === remark.messages.length - 1
                          ? actionFor(remark)
                          : null
                      }
                    />
                  );
                })}
              </li>
            );
          })}
        </ul>
      ) : null}
      {hints.length > 0 ? (
        <ul className={styles.list} aria-label={t('hintsLabel')}>
          {hints.map((hint) => (
            <li
              key={`${hint.ruleId}:${hint.layerKey}`}
              className={styles.neutral}
              data-testid="cut-hint"
            >
              <b>{hint.message[locale].title}</b> {hint.message[locale].text}{' '}
              {hint.message[locale].suggestion}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
