'use client';

import type { EstimateLine, LineComponent } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type { SpecComponentsItem } from '@/components/ui';
import { useLang } from '@/lib/api/catalog';
import { ownName, visibleAccessory } from '@/lib/engine/accessory-component';
import type { RoomPricing } from '../shell/use-room-pricing';

const KEYS = {
  MATERIAL: 'material',
  LABOR: 'labor',
  PREP: 'prep',
} as const;

const PREP_PART_KEYS = {
  PLASTER: 'plaster',
  PUTTY: 'putty',
} as const;

function labelKey(
  kind: keyof typeof KEYS,
  prepPart: LineComponent['prepPart'],
) {
  return kind === 'PREP' && prepPart ? PREP_PART_KEYS[prepPart] : KEYS[kind];
}

export type SpecCategory = {
  id: string;
  name: string;
  surface: 'FLOOR' | 'WALLS' | 'CEILING' | 'NONE';
};

export type LineDetails = {
  items: SpecComponentsItem[];
  laborMissing: boolean;
};

export function useSpecComponents(
  pricing: RoomPricing | null,
  categories: readonly SpecCategory[],
): (line: EstimateLine | null | undefined) => LineDetails {
  const t = useTranslations('Specification');
  const tSurface = useTranslations('Surface');
  const lang = useLang();

  return useCallback(
    (line) => {
      if (!pricing || !line?.components) {
        return { items: [], laborMissing: false };
      }
      const nameOf = (key: string) =>
        ownName(pricing.pricing.accessories, key)?.[lang];
      const hasAccessory = line.components.some(
        (component) => visibleAccessory(component, nameOf) !== undefined,
      );
      if (!pricing.partial && !hasAccessory) {
        return { items: [], laborMissing: false };
      }
      const amounts = pricing.formatParts(line);
      const items = line.components.flatMap((component, index) => {
        const id = `${component.kind}-${index}`;
        if (component.sharedWithCategoryId) {
          const owner = categories.find(
            (category) => category.id === component.sharedWithCategoryId,
          );
          return owner && owner.surface !== 'NONE'
            ? [
                {
                  id,
                  label: t('prepShared', {
                    surface: tSurface(`for.${owner.surface}`),
                    name: owner.name,
                  }),
                },
              ]
            : [];
        }
        if (component.kind === 'ACCESSORY') {
          const accessory = visibleAccessory(component, nameOf);
          return accessory
            ? [{ id, label: accessory.name, amount: amounts[index] }]
            : [];
        }
        if (component.kind !== 'MATERIAL' && component.amountCents === 0) {
          return [];
        }
        return [
          {
            id,
            label: t(
              `components.${labelKey(component.kind, component.prepPart)}`,
            ),
            amount: amounts[index],
          },
        ];
      });
      return {
        items,
        laborMissing: line.warnings.some(
          (warning) => warning.code === 'LABOR_RATE_MISSING',
        ),
      };
    },
    [pricing, categories, t, tSurface, lang],
  );
}
