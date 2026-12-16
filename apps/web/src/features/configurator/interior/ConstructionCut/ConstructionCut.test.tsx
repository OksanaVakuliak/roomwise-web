import type { Cuts } from '@roomwise/calc-engine';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { useDraft } from '@/stores/draft';
import { resetExchangeRate } from '@/stores/exchange-rate';
import { categoryIds, productIds } from '@/test/fixtures/catalog';
import { makePricingWithWallCuts } from '@/test/fixtures/cuts';
import { makeInteriorDraft } from '@/test/fixtures/draft';
import { setLoadedRate } from '@/test/fixtures/exchange-rate';
import { makePricingData } from '@/test/fixtures/pricing-data';
import {
  forEachLocale,
  forEachTheme,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { ConstructionCut, type ConstructionCutProps } from './ConstructionCut';

const runCutsControl = vi.hoisted(() => ({
  fail: false,
  transform: null as ((cuts: Cuts) => Cuts) | null,
}));

vi.mock('@/lib/engine/cuts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/engine/cuts')>();
  return {
    ...actual,
    runCuts: (...args: Parameters<typeof actual.runCuts>) => {
      if (runCutsControl.fail) {
        throw new Error('cuts failed');
      }
      const result = actual.runCuts(...args);
      return result && runCutsControl.transform
        ? runCutsControl.transform(result)
        : result;
    },
  };
});

const monitoring = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@/lib/monitoring/client', () => monitoring);

const catalogs = { en, uk };
const livingId = '00000000-0000-4000-8000-000000000301';

function seedDraft(floorProductId: string | null = productIds.laminate) {
  const draft = makeInteriorDraft();
  useDraft.setState({
    ...draft,
    revision: 1,
    rooms: draft.rooms.map((room) =>
      room.clientId === livingId
        ? {
            ...room,
            selections: {
              ...room.selections,
              [categoryIds.floor]: {
                productId: floorProductId,
                disabled: false,
                source: 'style' as const,
              },
            },
          }
        : room,
    ),
  });
}

function renderCut(
  options: Parameters<typeof renderWithProviders>[1] = {},
  surface: ConstructionCutProps['surface'] = 'FLOOR',
) {
  return renderWithProviders(
    <ConstructionCut roomClientId={livingId} size="mobile" surface={surface} />,
    options,
  );
}

describe('ConstructionCut', () => {
  beforeEach(() => {
    runCutsControl.fail = false;
    runCutsControl.transform = null;
    resetExchangeRate();
    clearEstimateCache();
    seedDraft();
  });

  it.each(forEachLocale)(
    'shows the heading, note, layers and total thickness in %s',
    (locale) => {
      renderCut({ locale });
      const text = catalogs[locale].Cut;

      expect(
        screen.getByRole('heading', { name: text.title }),
      ).toBeInTheDocument();
      expect(screen.getByText(text.note)).toBeInTheDocument();
      const layers = within(
        screen.getByRole('list', { name: text.layersLabel }),
      ).getAllByRole('listitem');
      expect(layers.length).toBeGreaterThan(2);
      expect(layers[0]).toHaveTextContent(text.statusNote.new);
      expect(layers[0]).toHaveTextContent(
        text.layerName.replace('{name}', '').replace('{mm, number}', '8'),
      );
      expect(layers.at(-1)).toHaveTextContent(text.statusNote.existing);
      expect(layers.at(-1)).not.toHaveTextContent(/\$|₴|грн|UAH/);
      expect(
        screen.getByText(text.total.replace('{mm, number}', '260')),
      ).toBeInTheDocument();
    },
  );

  it('prices new layers in the chosen currency', () => {
    renderCut({ currency: 'USD' });
    const [first] = within(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).getAllByRole('listitem');

    expect(first).toHaveTextContent('$');
  });

  it('shows UAH amounts when the currency is UAH', () => {
    setLoadedRate();
    renderCut({ currency: 'UAH' });
    const [first] = within(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).getAllByRole('listitem');

    expect(first).toHaveTextContent(/₴|UAH/);
  });

  it('marks a layer without thickness as not specified', () => {
    const data = makePricingData();
    renderCut({
      pricing: {
        ...data,
        products: data.products.map((product) =>
          product.id === productIds.laminate
            ? { ...product, thicknessMm: null }
            : product,
        ),
      } as typeof data,
    });

    expect(
      screen.getByText(new RegExp(en.Cut.thicknessUnknown)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^at least \d+(\.\d+)? mm to the slab$/),
    ).toBeInTheDocument();
  });

  function mapFloor(
    change: (
      construction: Cuts['rooms'][number]['constructions'][number],
    ) => Cuts['rooms'][number]['constructions'],
  ) {
    runCutsControl.transform = (cuts) => ({
      rooms: cuts.rooms.map((room) => ({
        ...room,
        constructions: room.constructions.flatMap((construction) =>
          construction.surface === 'FLOOR'
            ? change(construction)
            : [construction],
        ),
      })),
    });
  }

  it('labels a new layer the engine could not price as not priced', () => {
    mapFloor((construction) => [
      {
        ...construction,
        layers: construction.layers.map((layer, index) =>
          index === 0 ? { ...layer, amountCents: null } : layer,
        ),
      },
    ]);
    renderCut({ locale: 'en' });
    const [first] = within(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).getAllByRole('listitem');
    expect(first).toHaveTextContent(en.Cut.priceUnknown);
    expect(first).not.toHaveTextContent(en.Cut.priceIncluded);
  });

  it('announces an insert with the layer it sits in', () => {
    mapFloor((construction) => {
      const [host] = construction.layers;
      if (!host) {
        throw new Error('Fixture lacks a floor layer');
      }
      return [
        {
          ...construction,
          layers: [
            {
              ...host,
              key: 'cable',
              role: 'INSERT',
              name: { en: 'Cable in a chase', uk: 'Кабель у штробі' },
            },
            host,
          ],
        },
      ];
    });
    renderCut({ locale: 'en' });
    const [insert, host] = within(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).getAllByRole('listitem');
    expect(host).not.toHaveTextContent(/layer:/);
    expect(insert?.textContent).toMatch(/layer:\s*Cable in a chase/);
    expect(insert).toHaveTextContent(en.Cut.insertNote);
    expect(insert).not.toHaveTextContent(en.Cut.statusNote.new);
  });

  it('hides floor categories with nothing chosen when another one is chosen', () => {
    mapFloor((construction) => [
      construction,
      { ...construction, categoryId: 'cat-floor-extra', productId: null },
    ]);
    renderCut({ locale: 'en' });
    expect(
      screen.getAllByRole('list', { name: en.Cut.layersLabel }),
    ).toHaveLength(1);
    expect(screen.queryByText(/% of the area/)).not.toBeInTheDocument();
  });

  it('shows a hint when no floor covering is chosen', () => {
    seedDraft(null);
    renderCut();

    expect(screen.getByText(en.Cut.empty)).toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).toBeInTheDocument();
  });

  it('links a problem layer to its remark', () => {
    mapFloor((construction) => {
      const layer = construction.layers[1];
      return [
        {
          ...construction,
          layers: construction.layers.map((item, index) =>
            index === 1 ? { ...item, status: 'PROBLEM', revision: 1 } : item,
          ),
          remarks: [
            {
              number: 1,
              layerKey: layer?.key ?? '',
              ruleIds: ['rule-x'],
              severity: 'PROBLEM',
              messages: [
                {
                  uk: { title: 'Н', text: 'Т', suggestion: 'П' },
                  en: {
                    title: 'Note 1.',
                    text: 'Bad pair.',
                    suggestion: 'Pick another.',
                  },
                },
              ],
            },
          ],
        },
      ];
    });
    renderCut({ locale: 'en' });
    const layer = within(
      screen.getByRole('list', { name: en.Cut.layersLabel }),
    ).getAllByRole('listitem')[1];
    const remarkId = layer?.getAttribute('aria-describedby') ?? '';

    expect(remarkId).not.toBe('');
    expect(document.getElementById(remarkId)).toHaveTextContent('Bad pair.');
  });

  it('shows an error with a retry that recovers', async () => {
    runCutsControl.fail = true;
    monitoring.captureException.mockClear();
    renderCut();

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(monitoring.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'cuts failed' }),
    );
    runCutsControl.fail = false;
    runCutsControl.transform = null;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: en.SystemStates.retry }),
      );
    });

    expect(
      await screen.findByRole('list', { name: en.Cut.layersLabel }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('wall and ceiling constructions', () => {
    const withCuts = () => ({ pricing: makePricingWithWallCuts() });

    it.each(forEachLocale)('shows the wall cut for walls in %s', (locale) => {
      renderCut({ locale, ...withCuts() }, 'WALLS');
      const text = catalogs[locale].Cut;

      expect(
        screen.getByRole('heading', { name: text.titleWalls }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: text.title }),
      ).not.toBeInTheDocument();
      const layers = within(
        screen.getByRole('list', { name: text.layersLabelWalls }),
      ).getAllByRole('listitem');
      expect(layers.at(-1)).toHaveTextContent(text.statusNote.existing);
      expect(
        screen.queryByRole('group', { name: text.switchLabel }),
      ).not.toBeInTheDocument();
      const mm = (pattern: string) =>
        new RegExp(`^${pattern.replace('{mm, number}', '[\\d.,]+')}$`);
      expect(screen.getByText(mm(text.totalWalls))).toBeInTheDocument();
      expect(
        screen.getByText(locale === 'uk' ? /^120,3 мм/ : /^120\.3 mm/),
      ).toBeInTheDocument();
      expect(screen.queryByText(mm(text.total))).not.toBeInTheDocument();
    });

    it.each(forEachLocale)(
      'shows the ceiling cut for the ceiling in %s',
      (locale) => {
        renderCut({ locale, ...withCuts() }, 'CEILING');
        const text = catalogs[locale].Cut;

        expect(
          screen.getByRole('heading', { name: text.titleCeiling }),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('list', { name: text.layersLabelCeiling }),
        ).toBeInTheDocument();
        expect(
          screen.queryByText(
            new RegExp(text.total.replace('{mm, number}', '\\d+')),
          ),
        ).not.toBeInTheDocument();
      },
    );

    it('keeps the floor cut for a category without a surface and offers the switch', () => {
      renderCut({ locale: 'en', ...withCuts() }, 'NONE');

      expect(
        screen.getByRole('heading', { name: en.Cut.title }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: en.Cut.switchFloor }),
      ).toHaveAttribute('aria-pressed', 'true');
    });

    it('keeps the switch for a category without a surface when the room has no constructions', () => {
      runCutsControl.transform = (cuts) => ({
        ...cuts,
        rooms: cuts.rooms.map((room) => ({ ...room, constructions: [] })),
      });
      renderCut({ ...withCuts() }, 'NONE');

      expect(
        screen.getByRole('group', { name: en.Cut.switchLabel }),
      ).toBeInTheDocument();
      expect(screen.getByText(en.Cut.empty)).toBeInTheDocument();
    });

    it('switches between the constructions of a category without a surface', () => {
      renderCut({ locale: 'en', ...withCuts() }, 'NONE');

      fireEvent.click(screen.getByRole('button', { name: en.Cut.switchWalls }));
      expect(
        screen.getByRole('heading', { name: en.Cut.titleWalls }),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: en.Cut.switchCeiling }),
      );
      expect(
        screen.getByRole('heading', { name: en.Cut.titleCeiling }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: en.Cut.switchFloor }));
      expect(
        screen.getByRole('heading', { name: en.Cut.title }),
      ).toBeInTheDocument();
    });

    it('hints that no finish is chosen when the ceiling has none', () => {
      const draft = useDraft.getState();
      useDraft.setState({
        rooms: draft.rooms.map((room) =>
          room.clientId === livingId
            ? {
                ...room,
                selections: {
                  ...room.selections,
                  [categoryIds.ceiling]: {
                    productId: null,
                    disabled: false,
                    source: 'style' as const,
                  },
                },
              }
            : room,
        ),
      });
      renderCut({ locale: 'en', ...withCuts() }, 'CEILING');

      expect(screen.getByText(en.Cut.emptyCeiling)).toBeInTheDocument();
      expect(
        screen.getByRole('list', { name: en.Cut.layersLabelCeiling }),
      ).toBeInTheDocument();
    });

    it('has no drafting letters in the titles', () => {
      for (const catalog of [en, uk]) {
        const titles = [
          catalog.Cut.title,
          catalog.Cut.titleWalls,
          catalog.Cut.titleCeiling,
          catalog.Cut.switchFloor,
          catalog.Cut.switchWalls,
          catalog.Cut.switchCeiling,
        ];
        for (const title of titles) {
          expect(title).not.toMatch(/[АБВAB]\s?[–-]\s?[АБВAB]/);
        }
      }
    });

    it('has no violations with the switch in both locales', async () => {
      for (const locale of ['en', 'uk'] as const) {
        const { container, unmount } = renderCut(
          { locale, ...withCuts() },
          'NONE',
        );
        expect(
          await axe(container, { rules: { region: { enabled: false } } }),
        ).toHaveNoViolations();
        unmount();
      }
    });
  });

  describe('accessibility', () => {
    it.each(
      forEachLocale.flatMap(([locale]) =>
        forEachTheme.map(([theme]) => [locale, theme] as const),
      ),
    )('has no violations in %s, %s theme', async (locale, theme) => {
      const { container } = renderCut({ locale, theme });

      expect(
        await axe(container, { rules: { region: { enabled: false } } }),
      ).toHaveNoViolations();
    });
  });
});
