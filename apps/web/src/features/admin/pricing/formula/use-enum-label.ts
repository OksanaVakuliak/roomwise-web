import { useTranslations } from 'next-intl';

const OBJECT_FORM_KEYS: Record<string, string> = {
  ROUGH: 'finishRough',
  PRE_FINISH: 'finishPre',
  LIVED_IN: 'finishLivedIn',
  FULL: 'scopeFull',
  PARTIAL: 'scopePartial',
};

export function useEnumLabel() {
  const t = useTranslations('AdminFormula.preview');
  const tObject = useTranslations('ObjectStep.form');

  return (value: string) => {
    const objectKey = OBJECT_FORM_KEYS[value];
    return objectKey
      ? tObject(objectKey as never)
      : t(`options.${value}` as never);
  };
}
