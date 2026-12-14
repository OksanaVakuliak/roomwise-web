'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { TapeRule, TapeStep } from '@/components/ui';
import { STEP_PATHS } from '@/config/routes';
import {
  STEP_LABEL_KEYS,
  STEP_NUMBERS,
} from '@/features/configurator/shell/step-path';
import { useRouter } from '@/i18n/navigation';
import { STEP_ORDER } from '@/lib/draft/steps';

const [FIRST_STEP] = STEP_ORDER;

export function HomeStepTape() {
  const t = useTranslations('Configurator');
  const router = useRouter();
  const start = useCallback(
    () => router.push(STEP_PATHS[FIRST_STEP]),
    [router],
  );

  return (
    <TapeRule size="responsive" label={t('tapeLabel')}>
      <TapeStep
        size="responsive"
        number={t('homeStep.number')}
        label={t('homeStep.label')}
        state="now"
        stateLabel={t('state.now')}
      />
      {STEP_ORDER.map((step) => (
        <TapeStep
          key={step}
          size="responsive"
          number={STEP_NUMBERS[step]}
          label={t(STEP_LABEL_KEYS[step])}
          state="later"
          stateLabel={t('state.later')}
          available={step === FIRST_STEP}
          onClick={step === FIRST_STEP ? start : undefined}
        />
      ))}
    </TapeRule>
  );
}
