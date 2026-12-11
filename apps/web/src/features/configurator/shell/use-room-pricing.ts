'use client';

import {
  type Cuts,
  convertCentsToKopecks,
  type EstimateLine,
  type PricingData,
} from '@roomwise/calc-engine';
import { type Locale, useLocale } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { type CardCostContext, cardCostContext } from '@/lib/engine/card-cost';
import { type CutLayerData, cutsKopecks, runCuts } from '@/lib/engine/cuts';
import { partKopecks } from '@/lib/engine/part-kopecks';
import { runEstimate } from '@/lib/engine/run-estimate';
import { displayMoney, type ExchangeRate, unitPrice } from '@/lib/format';
import { useDraft, useDraftValue } from '@/stores/draft';
import { usePricingData } from '@/stores/pricing-data';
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
  formatLayer: (layer: CutLayerData) => string;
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

  const layerKopecks = useMemo(() => {
    if (pricing === null || version === null || lines === null) {
      return new Map<CutLayerData, number | null>();
    }
    try {
      const cuts = runCuts({
        draft,
        draftRevision: revision,
        pricing,
        pricingVersion: version,
        currency: 'UAH',
      });
      return cuts === null
        ? new Map<CutLayerData, number | null>()
        : cutsKopecks(cuts, lines, pricing.exchangeRate?.rate ?? null);
    } catch {
      return new Map<CutLayerData, number | null>();
    }
  }, [draft, revision, pricing, version, lines]);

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
      formatLayer: (layer) =>
        displayMoney(
          layer.amountCents ?? 0,
          layerKopecks.get(layer) ??
            (pricing.exchangeRate
              ? convertCentsToKopecks(
                  layer.amountCents ?? 0,
                  pricing.exchangeRate.rate,
                )
              : null),
          currency,
          locale,
        ),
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
  }, [
    pricing,
    version,
    lines,
    layerKopecks,
    draft,
    productsById,
    currency,
    rate,
    locale,
  ]);
}

export type RoomCutsState =
  | { status: 'loading' }
  | { status: 'error'; attempt: number; retry: () => void }
  | { status: 'empty' }
  | { status: 'ready'; room: Cuts['rooms'][number] };

export function useRoomCuts(roomClientId: string): RoomCutsState {
  const draft = useDraftValue();
  const revision = useDraft((state) => state.revision);
  const pricing = usePricingData((state) => state.data);
  const version = usePricingData((state) => state.version);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return useMemo<RoomCutsState>(() => {
    if (pricing === null || version === null) {
      return { status: 'loading' };
    }
    try {
      const result = runCuts({
        draft,
        draftRevision: revision,
        pricing,
        pricingVersion: version,
        currency: 'UAH',
      });
      const room = result?.rooms.find(
        (entry) => entry.roomClientId === roomClientId,
      );
      if (!room || room.constructions.length === 0) {
        return { status: 'empty' };
      }
      return { status: 'ready', room };
    } catch {
      return { status: 'error', attempt, retry };
    }
  }, [draft, revision, pricing, version, roomClientId, retry, attempt]);
}
