'use client';

import type { RuleLevel } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';
import { Banner, Button, SectionHeader } from '@/components/ui';
import type { FormulaCheck } from '@/features/admin/pricing/formula';
import { ReadableFormula } from '@/features/admin/pricing/readable';
import {
  buildFormulas,
  type RuleTemplate,
  type TemplateProblem,
} from '@/features/admin/pricing/templates';
import styles from './Builder.module.css';
import { CompositeBuilder } from './CompositeBuilder';
import { MaterialBuilder } from './MaterialBuilder';

export type RuleBuilderProps = {
  level: RuleLevel;
  template: RuleTemplate;
  problems: readonly TemplateProblem[];
  check: FormulaCheck;
  onChange: (template: RuleTemplate) => void;
};

export function RuleBuilder({
  level,
  template,
  problems,
  check,
  onChange,
}: RuleBuilderProps) {
  const t = useTranslations('AdminRules.builder');
  const tVars = useTranslations('AdminFormula.vars');
  const summaryId = useId();
  const { coefficients } = check;

  const ready = check.coefficientsStatus === 'ready';
  const formulas = useMemo(
    () =>
      ready && problems.length === 0 ? buildFormulas(level, template) : null,
    [level, template, problems, ready],
  );
  const summary = formulas
    ? [
        { kind: 'quantity', source: formulas.quantityFormula },
        { kind: 'cost', source: formulas.costFormula },
        { kind: 'labor', source: formulas.laborFormula },
      ].filter(
        (item): item is { kind: string; source: string } =>
          item.source !== null,
      )
    : [];

  const subjectLabel = (subject: string | null) => {
    if (subject === null) return '';
    return tVars.has(`${subject}.label` as never)
      ? tVars(`${subject}.label` as never)
      : subject;
  };

  return (
    <div className={styles.root}>
      {check.coefficientsStatus === 'error' ? (
        <Banner
          variant="error"
          action={
            <Button onClick={check.retryCoefficients}>
              {t('coefficient.retry')}
            </Button>
          }
        >
          {t('coefficient.failed')}
        </Banner>
      ) : null}
      {template.kind === 'material' ? (
        <MaterialBuilder
          level={level}
          template={template}
          coefficients={coefficients}
          onChange={onChange}
        />
      ) : (
        <CompositeBuilder
          level={level}
          template={template}
          coefficients={coefficients}
          onChange={onChange}
        />
      )}
      {problems.length > 0 ? (
        <Banner variant="warning" title={t('problems.title')}>
          <ul className={styles.problems}>
            {problems.map((problem) => (
              <li key={`${problem.code}:${problem.subject}`}>
                {t(
                  `problems.${problem.code}` as never,
                  {
                    subject: subjectLabel(problem.subject),
                  } as never,
                )}
              </li>
            ))}
          </ul>
        </Banner>
      ) : null}
      {summary.length > 0 ? (
        <section className={styles.section} aria-labelledby={summaryId}>
          <SectionHeader id={summaryId} level={3} title={t('summary.title')} />
          <dl className={styles.summary}>
            {summary.map((item) => (
              <div key={item.kind} className={styles.summaryItem}>
                <dt className={styles.summaryTerm}>
                  {t(`summary.${item.kind}` as never)}
                </dt>
                <dd className={styles.summaryValue}>
                  <ReadableFormula
                    source={item.source}
                    coefficients={coefficients}
                  />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
