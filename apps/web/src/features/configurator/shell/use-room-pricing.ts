'use client';

import {
  type Cuts,
  convertCentsToKopecks,
  type EstimateLine,
  type PricingData,
} from '@roomwise/calc-engine';
import { type Locale, useLocale } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { selectProduct } from '@/lib/draft/selections';
import { type CardCostContext, cardCostContext } from '@/lib/engine/card-cost';
import { type CutLayerData, cutsKopecks, runCuts } from '@/lib/engine/cuts';
import { partKopecks } from '@/lib/engine/part-kopecks';
import { runEstimate } from '@/lib/engine/run-estimate';
import { displayMoney, type ExchangeRate, unitPrice } from '@/lib/format';
import { captureException } from '@/lib/monitoring/client';
import { useDraft, useDraftValue } from '@/stores/draft';
import { checkPricingData, usePricingData } from '@/stores/pricing-data';
import { useDisplayCurrency } from '@/stores/use-display-currency';

export type RoomPricing = {
  pricing: PricingData;
  productsById: ReadonlyMap<string, PricingData['products'][number]>;
  context: CardCostContext;
  partial: boolean;
  rate: ExchangeRate | undefined;
  materialsLine: (
    roomClientId: string,
    categoryId: string,
  ) => EstimateLine | null;
  line: (lineId: string) => EstimateLine | null;
  formatLine: (line: EstimateLine) => string;
  formatTotal: (lines: readonly EstimateLine[]) => string;
  formatUnitPrice: (cents: number) => string;
  formatParts: (line: EstimateLine) => string[];
};

export function useRoomPricing(): RoomPricing | null {
  const locale: Locale = useLocale();
  const draft = useDraftValue();
  const revision = useDraft((state) => state.revision);
  const pricing = usePricingData((state) => state.data);
  const version = usePricingData((state) => state.version);
  const { currency, rate } = useDisplayCurrency();

  const lines = useMemo(() => {
    if (pricing === null || version === null) {
      return null;
    }
    const { estimate } = runEstimate({
      draft,
      draftRevision: revision,
      pricing,
      pricingVersion: version,
      currency: 'UAH',
    });
    return new Map((estimate?.lines ?? []).map((line) => [line.id, line]));
  }, [draft, revision, pricing, version]);

  const productsById = useMemo(
    () => new Map((pricing?.products ?? []).map((item) => [item.id, item])),
    [pricing],
  );

  return useMemo(() => {
    if (pricing === null || version === null || lines === null) {
      return null;
    }
    return {
      pricing,
      context: cardCostContext(draft, pricing, version, 'UAH'),
      partial: draft.object.scope === 'PARTIAL',
      productsById,
      rate,
      materialsLine: (roomClientId, categoryId) =>
        lines.get(`MATERIALS:${roomClientId}:${categoryId}`) ?? null,
      line: (lineId) => lines.get(lineId) ?? null,
      formatLine: (line) =>
        displayMoney(line.amountCents, line.amountUahKopecks, currency, locale),
      formatTotal: (total) => {
        const cents = total.reduce((sum, line) => sum + line.amountCents, 0);
        const kopecks = total.reduce<number | null>(
          (sum, line) =>
            sum === null || line.amountUahKopecks === null
              ? null
              : sum + line.amountUahKopecks,
          0,
        );
        return displayMoney(cents, kopecks, currency, locale);
      },
      formatUnitPrice: (cents) => unitPrice(cents, currency, locale, rate),
      formatParts: (line) => {
        const parts = line.components ?? [];
        const kopecks = partKopecks(
          parts.map((part) => part.amountCents),
          line.amountUahKopecks,
          pricing.exchangeRate?.rate ?? null,
        );
        return parts.map((part, index) =>
          displayMoney(
            part.amountCents,
            kopecks[index] ?? null,
            currency,
            locale,
          ),
        );
      },
    };
  }, [pricing, version, lines, draft, productsById, currency, rate, locale]);
}

export type RoomCutsState =
  | { status: 'loading' }
  | {
      status: 'error';
      error: unknown;
      attempt: number;
      retry: () => Promise<void>;
    }
  | { status: 'empty' }
  | {
      status: 'ready';
      room: Cuts['rooms'][number];
      formatLayer: (layer: CutLayerData) => string;
      formatDelta: (categoryId: string, replacement: CutReplacement) => string;
    };

export type CutReplacement = { productId: string; deltaCents: number };

export function useRoomCuts(roomClientId: string): RoomCutsState {
  const locale: Locale = useLocale();
  const draft = useDraftValue();
  const revision = useDraft((state) => state.revision);
  const pricing = usePricingData((state) => state.data);
  const version = usePricingData((state) => state.version);
  const { currency } = useDisplayCurrency();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(async () => {
    await checkPricingData();
    setAttempt((value) => value + 1);
  }, []);

  const state = useMemo<RoomCutsState>(() => {
    if (pricing === null || version === null) {
      return { status: 'loading' };
    }
    try {
      const input = {
        draft,
        draftRevision: revision,
        pricing,
        pricingVersion: version,
        currency: 'UAH' as const,
      };
      const result = runCuts(input);
      const room = result?.rooms.find(
        (entry) => entry.roomClientId === roomClientId,
      );
      if (!result || !room || room.constructions.length === 0) {
        return { status: 'empty' };
      }
      const { estimate } = runEstimate(input);
      const rate = pricing.exchangeRate?.rate ?? null;
      const deltas = new Map<string, string>();
      const kopecks = cutsKopecks(
        result,
        new Map((estimate?.lines ?? []).map((line) => [line.id, line])),
        rate,
      );
      return {
        status: 'ready',
        room,
        formatLayer: (layer) =>
          displayMoney(
            layer.amountCents ?? 0,
            kopecks.get(layer) ??
              (rate === null
                ? null
                : convertCentsToKopecks(layer.amountCents ?? 0, rate)),
            currency,
            locale,
          ),
        formatDelta: (categoryId, { productId, deltaCents }) => {
          const key = `${categoryId}:${productId}`;
          const known = deltas.get(key);
          if (known !== undefined) {
            return known;
          }
          let cents = deltaCents;
          let kopecks: number | null =
            rate === null
              ? null
              : Math.sign(deltaCents) *
                convertCentsToKopecks(Math.abs(deltaCents), rate);
          try {
            const swapped = runEstimate({
              ...input,
              draft: selectProduct(draft, roomClientId, categoryId, productId),
              draftRevision: revision + 1,
            }).estimate;
            if (estimate && swapped) {
              cents = swapped.totals.usdCents - estimate.totals.usdCents;
              kopecks =
                estimate.totals.uahKopecks === null ||
                swapped.totals.uahKopecks === null
                  ? null
                  : swapped.totals.uahKopecks - estimate.totals.uahKopecks;
            }
          } catch (error) {
            captureException(error);
          }
          const shown =
            currency === 'UAH' && kopecks !== null ? kopecks : cents;
          const text = `${shown < 0 ? '−' : '+'}${displayMoney(
            Math.abs(cents),
            kopecks === null ? null : Math.abs(kopecks),
            currency,
            locale,
          )}`;
          deltas.set(key, text);
          return text;
        },
      };
    } catch (error) {
      return { status: 'error', error, attempt, retry };
    }
  }, [
    draft,
    revision,
    pricing,
    version,
    roomClientId,
    retry,
    attempt,
    currency,
    locale,
  ]);

  useEffect(() => {
    if (state.status === 'error') {
      captureException(state.error);
    }
  }, [state]);

  return state;
}
