'use client';

import { useLocale } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { type Currency, moneyMinor } from '@/lib/format';
import { useExchangeRate } from '@/stores/exchange-rate';
import { usePreferences } from '@/stores/preferences';
import { FALLBACK_UAH_PER_USD } from './demo-flat';

export type DemoMoney = {
  currency: Currency;
  amount: (cents: number) => number;
  format: (minor: number) => string;
  unit: (cents: number) => string;
};

export function useDemoMoney(): DemoMoney {
  const locale = useLocale();
  const preferred = usePreferences((state) => state.currency);
  const status = useExchangeRate((state) => state.status);
  const loaded = useExchangeRate((state) => state.rate);
  const currency: Currency =
    preferred === 'UAH' && status !== 'unavailable' ? 'UAH' : 'USD';
  const uahPerUsd = loaded?.uahPerUsd ?? FALLBACK_UAH_PER_USD;

  const amount = useCallback(
    (cents: number) =>
      currency === 'UAH'
        ? Math.round((cents / 100) * uahPerUsd) * 100
        : Math.round(cents / 100) * 100,
    [currency, uahPerUsd],
  );
  const format = useCallback(
    (minor: number) => moneyMinor(minor, currency, locale),
    [currency, locale],
  );
  const unit = useCallback(
    (cents: number) =>
      currency === 'UAH'
        ? moneyMinor(amount(cents), 'UAH', locale)
        : moneyMinor(cents, 'USD', locale),
    [amount, currency, locale],
  );

  return useMemo(
    () => ({ currency, amount, format, unit }),
    [currency, amount, format, unit],
  );
}
