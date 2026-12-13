'use client';

import { useLocale } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { type Currency, moneyMinor } from '@/lib/format';
import { useDisplayCurrency } from '@/stores/use-display-currency';

export type DemoMoney = {
  currency: Currency;
  rateKey: string;
  amount: (cents: number) => number;
  format: (minor: number) => string;
  unit: (cents: number) => string;
};

export function useDemoMoney(): DemoMoney {
  const locale = useLocale();
  const { currency, rate } = useDisplayCurrency();
  const uahPerUsd = rate?.uahPerUsd ?? 0;
  const rateKey = currency === 'UAH' ? String(uahPerUsd) : currency;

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
    () => ({ currency, rateKey, amount, format, unit }),
    [currency, rateKey, amount, format, unit],
  );
}
