'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Fragment, type ReactNode, useMemo } from 'react';
import { Link, Tooltip } from '@/components/ui';
import { cx } from '@/lib/cx';
import { useEnumLabel } from '../formula/use-enum-label';
import {
  type ComparisonOperator,
  describeFormula,
  type ReadableNode,
} from './describe';
import styles from './ReadableFormula.module.css';

export type ReadableCoefficient = {
  id: string;
  key: string;
  name: { en: string; uk: string };
  value: number;
  unit?: { en: string; uk: string };
};

export type ReadableFormulaProps = {
  source: string;
  coefficients: readonly ReadableCoefficient[];
  className?: string;
};

const COMPARISON_KEYS: Record<ComparisonOperator, string> = {
  '<': 'lt',
  '>': 'gt',
  '<=': 'le',
  '>=': 'ge',
  '==': 'eq',
  '!=': 'ne',
};

const positioned = <T,>(items: readonly T[]) =>
  items.map((item, position) => ({ item, position }));

const coefficientHref = (id: string) => `/admin/pricing/coefficients/${id}`;

export function ReadableFormula({
  source,
  coefficients,
  className,
}: ReadableFormulaProps) {
  const t = useTranslations('AdminFormula.readable');
  const tVars = useTranslations('AdminFormula.vars');
  const tFunctions = useTranslations('AdminFormula.functions');
  const format = useFormatter();
  const locale = useLocale() as 'en' | 'uk';
  const enumLabel = useEnumLabel();
  const tree = useMemo(() => describeFormula(source), [source]);
  const byKey = useMemo(
    () => new Map(coefficients.map((item) => [item.key, item])),
    [coefficients],
  );

  if (tree === null) {
    return <p className={cx(styles.root, className)}>{t('unreadable')}</p>;
  }

  const number = (value: number) =>
    format.number(value, { maximumFractionDigits: 4 });

  const midSentence = (label: string) =>
    label.charAt(0).toLocaleLowerCase(locale) + label.slice(1);

  const variable = (name: string, lower = false) => {
    const label = tVars(`${name}.label` as never);
    const shown = lower ? midSentence(label) : label;
    return (
      <Tooltip content={tVars(`${name}.hint` as never)}>
        <span className={styles.variable} tabIndex={0}>
          {shown}
        </span>
      </Tooltip>
    );
  };

  const coefficient = (key: string) => {
    const item = byKey.get(key);
    if (!item) {
      return (
        <span className={styles.unknown}>
          {t('unknownCoefficient', { key })}
        </span>
      );
    }
    const unit = item.unit?.[locale];
    const value = unit
      ? t('coefficientValue', { value: number(item.value), unit })
      : number(item.value);
    return (
      <>
        <Link href={coefficientHref(item.id)}>{item.name[locale]}</Link>{' '}
        <span className={styles.muted}>({value})</span>
      </>
    );
  };

  const operator = (symbol: string) => (
    <span className={styles.operator}> {symbol} </span>
  );

  const joined = (
    nodes: ReadableNode[],
    separator: ReactNode,
    lower: boolean,
  ) =>
    positioned(nodes).map(({ item: node, position }) => (
      <Fragment key={position}>
        {position > 0 ? separator : null}
        {render(node, lower)}
      </Fragment>
    ));

  const comparison = (
    node: Extract<ReadableNode, { kind: 'comparison' }>,
    lower: boolean,
  ) => {
    const side = [node.left, node.right].find((item) => item.kind === 'enum');
    if (
      side?.kind === 'enum' &&
      (node.operator === '==' || node.operator === '!=')
    ) {
      return (
        <>
          {variable(side.variable, lower)}{' '}
          {node.operator === '==' ? t('is') : t('isNot')}{' '}
          <span className={styles.enum}>{enumLabel(side.value)}</span>
        </>
      );
    }
    return (
      <>
        {render(node.left, lower)}{' '}
        {t(`comparison.${COMPARISON_KEYS[node.operator]}` as never)}{' '}
        {render(node.right, lower)}
      </>
    );
  };

  function render(node: ReadableNode, lower = false): ReactNode {
    switch (node.kind) {
      case 'sum':
        return positioned(node.parts).map(({ item: part, position }) => (
          <Fragment key={position}>
            {position > 0 ? operator(part.sign === '+' ? '+' : '−') : null}
            {render(part.node, lower)}
          </Fragment>
        ));
      case 'product':
        return joined(node.factors, operator('×'), lower);
      case 'division':
        return (
          <>
            {render(node.left, lower)}
            {operator('÷')}
            {render(node.right, lower)}
          </>
        );
      case 'negate':
        return (
          <>
            <span className={styles.operator}>−</span>
            {render(node.node, lower)}
          </>
        );
      case 'group':
        return <>({render(node.node, lower)})</>;
      case 'variable':
        return variable(node.name, lower);
      case 'flag':
        return t('flag', {
          label: lower
            ? midSentence(tVars(`${node.name}.label` as never))
            : tVars(`${node.name}.label` as never),
          answer: node.value ? t('yes') : t('no'),
        });
      case 'coefficient':
        return coefficient(node.key);
      case 'number':
        return number(node.value);
      case 'boolean':
        return node.value ? t('yes') : t('no');
      case 'text':
        return `«${node.value}»`;
      case 'enum':
        return <span className={styles.enum}>{enumLabel(node.value)}</span>;
      case 'comparison':
        return comparison(node, lower);
      case 'logical':
        return joined(
          node.operands,
          <> {t(node.operator === 'and' ? 'and' : 'or')} </>,
          lower,
        );
      case 'not':
        return (
          <>
            {t('not')} {render(node.node, lower)}
          </>
        );
      case 'condition':
        return (
          <span className={styles.condition}>
            {positioned(node.branches).map(({ item: branch, position }) => (
              <span className={styles.branch} key={position}>
                {position === 0 ? t('if') : t('elseIf')}{' '}
                {render(branch.test, true)}: {render(branch.then)}
              </span>
            ))}
            <span className={styles.branch}>
              {t('otherwise')}: {render(node.otherwise)}
            </span>
          </span>
        );
      case 'call':
        return (
          <>
            {tFunctions(`${node.name}.label` as never)}(
            {joined(node.args, '; ', lower)})
          </>
        );
    }
  }

  return <div className={cx(styles.root, className)}>{render(tree)}</div>;
}
