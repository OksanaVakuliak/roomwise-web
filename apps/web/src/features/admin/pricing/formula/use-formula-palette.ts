import {
  FORMULA_FUNCTION_TABLE,
  FORMULA_VARIABLES,
  type RuleLevel,
} from '@roomwise/calc-engine';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import type { FormulaPaletteGroup } from '@/components/ui';
import type { AdminCoefficient } from '@/lib/admin-api/coefficients';
import { formulaKindsFor } from './formula-kinds';

export function useFormulaPalette(
  level: RuleLevel,
  coefficients: readonly AdminCoefficient[],
): FormulaPaletteGroup[] {
  const t = useTranslations('AdminFormula');
  const locale = useLocale() as 'en' | 'uk';

  return useMemo(() => {
    const names = FORMULA_VARIABLES[level].map(({ name }) => name);
    if (formulaKindsFor(level).includes('quantity')) names.push('quantity');
    return [
      {
        title: t('editor.groupVariables'),
        defaultOpen: true,
        items: names.map((name) => ({
          token: name,
          label: t(`vars.${name}.label` as never),
          hint: t(`vars.${name}.hint` as never),
        })),
      },
      {
        title: t('editor.groupCoefficients'),
        items: coefficients.map((coefficient) => ({
          token: `coef.${coefficient.key}`,
          label: coefficient.name[locale],
          hint: `${coefficient.value} ${coefficient.unit[locale]}`,
        })),
      },
      {
        title: t('editor.groupFunctions'),
        items: [...FORMULA_FUNCTION_TABLE.keys()].map((name) => ({
          token: `${name}()`,
          caretBack: 1,
          label: t(`functions.${name}.label` as never),
          hint: t(`functions.${name}.hint` as never),
        })),
      },
    ].filter((group) => group.items.length > 0);
  }, [level, coefficients, locale, t]);
}
