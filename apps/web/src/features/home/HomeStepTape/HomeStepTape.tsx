import { useLocale, useTranslations } from 'next-intl';
import { TapeRule, TapeStep } from '@/components/ui';
import { STEP_PATHS } from '@/config/routes';
import {
  STEP_LABEL_KEYS,
  STEP_NUMBERS,
} from '@/features/configurator/shell/step-path';
import { getPathname } from '@/i18n/navigation';
import { STEP_ORDER } from '@/lib/draft/steps';

export function HomeStepTape() {
  const t = useTranslations('Configurator');
  const tHome = useTranslations('Home.tape');
  const locale = useLocale();

  return (
    <TapeRule size="responsive" label={t('tapeLabel')}>
      <TapeStep
        size="responsive"
        number={tHome('number')}
        label={tHome('label')}
        state="now"
        stateLabel={t('state.now')}
      />
      {STEP_ORDER.map((step) => {
        const state = 'later';
        return (
          <TapeStep
            key={step}
            size="responsive"
            number={STEP_NUMBERS[step]}
            label={t(STEP_LABEL_KEYS[step])}
            state={state}
            stateLabel={t(`state.${state}`)}
            available
            href={getPathname({ href: STEP_PATHS[step], locale })}
          />
        );
      })}
    </TapeRule>
  );
}
