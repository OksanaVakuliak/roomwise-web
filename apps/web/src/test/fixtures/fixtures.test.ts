import {
  CompatibilityRuleSchema,
  ConfigurationSchema,
  CutsSchema,
  ElementCatalogSchema,
  LayerTemplateSchema,
  layoutRoom,
  PricingDataSchema,
  RoomLayoutSchema,
  resolveRoomElements,
  SnapshotElementsSchema,
} from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import {
  bathroomLayoutInput,
  bedroomLayoutInput,
  categoryIds,
  elementTypeIds,
  livingRoomLayoutInput,
  makeBathroomLayout,
  makeBedroomLayout,
  makeCategoryProducts,
  makeCuts,
  makeCutsVersionView,
  makeDefaultMaterials,
  makeElementCatalog,
  makeElementsVersionView,
  makeEngineering,
  makeLivingRoomLayout,
  makePartialDraft,
  makePinnedRoomLayout,
  makePricingData,
  makeRoomTypes,
  makeTightRoomLayout,
  makeVersionView,
  pinnedRoomLayoutInput,
  productIds,
  roomTypeIds,
  styleIds,
  tightRoomLayoutInput,
  withDefaultSwing,
} from './index';

describe('fixtures', () => {
  const pricing = makePricingData();

  it('parses pricing data with the engine schema', () => {
    expect(PricingDataSchema.safeParse(pricing).success).toBe(true);
    expect(pricing.version).toBeTruthy();
    expect(pricing.limits.rooms.max).toBe(15);
    expect(pricing.exchangeRate?.rate).toBeTruthy();
  });

  it('parses the elements of a saved snapshot with the engine schema', () => {
    const { elements } = makeElementsVersionView();
    expect(SnapshotElementsSchema.safeParse(elements).success).toBe(true);
    expect(elements?.rooms).toHaveLength(2);
  });

  it('keeps catalog ids consistent with pricing data', () => {
    const roomTypeCodes = pricing.roomTypes.map((type) => type.code);
    expect(Object.keys(roomTypeIds).sort()).toEqual([...roomTypeCodes].sort());
    expect(pricing.roomTypes.map((type) => type.id).sort()).toEqual(
      Object.values(roomTypeIds).sort(),
    );
    const pricedCategories = pricing.categories.map((category) => category.id);
    for (const type of makeRoomTypes().items) {
      expect(type.categories.map((category) => category.id)).toEqual(
        pricedCategories,
      );
    }
    for (const categoryId of Object.values(categoryIds)) {
      for (const product of makeCategoryProducts(categoryId).items) {
        const priced = pricing.products.find((item) => item.id === product.id);
        expect(priced?.categoryId).toBe(categoryId);
        expect(priced?.priceCents).toBe(product.priceCents);
      }
    }
    const pricedProducts = pricing.products.map((product) => product.id);
    for (const styleId of Object.values(styleIds)) {
      for (const item of makeDefaultMaterials(styleId).items) {
        expect(pricedProducts).toContain(item.productId);
      }
    }
    expect(Object.values(productIds).sort()).toEqual(
      [...pricedProducts].sort(),
    );
  });

  it('keeps engineering ids consistent with pricing data', () => {
    const engineering = makeEngineering();
    expect(engineering.packageItems.map((item) => item.id).sort()).toEqual(
      pricing.packageItems.map((item) => item.id).sort(),
    );
    expect(engineering.options.map((option) => option.id).sort()).toEqual(
      pricing.options.map((option) => option.id).sort(),
    );
  });

  it('keeps the version view totals equal to the sum of its lines', () => {
    const view = makeVersionView();
    expect(view.totals.usdCents).toBe(
      view.lines.reduce((sum, line) => sum + line.amountCents, 0),
    );
  });

  it('parses the version view configuration with the engine schema', () => {
    const { configuration } = makeVersionView();
    expect(ConfigurationSchema.safeParse(configuration).success).toBe(true);
    expect(configuration.scope).toBe('FULL');
  });

  it('keeps pricing rules and options covering every scope', () => {
    expect(pricing.rules.some((rule) => rule.level === 'SURFACE')).toBe(true);
    expect(pricing.rules.some((rule) => rule.laborFormula)).toBe(true);
    expect(
      pricing.options.some(
        (option) =>
          option.scopes.length === 1 &&
          option.scopes[0] === 'PARTIAL' &&
          option.priceCents === null &&
          option.priceCoefficientKeys.length > 0,
      ),
    ).toBe(true);
  });

  it('builds a partial draft', () => {
    expect(makePartialDraft().object.scope).toBe('PARTIAL');
  });

  it('ships a floor template and four compatibility rules', () => {
    expect(pricing.layerTemplates).toHaveLength(1);
    expect(pricing.compatibilityRules).toHaveLength(4);
    for (const template of pricing.layerTemplates ?? []) {
      expect(LayerTemplateSchema.safeParse(template).success).toBe(true);
    }
    for (const rule of pricing.compatibilityRules ?? []) {
      expect(CompatibilityRuleSchema.safeParse(rule).success).toBe(true);
    }
  });

  it('builds cuts for every scenario', () => {
    const plain = makeCuts('laminate');
    const heated = makeCuts('heatedLaminate');
    const shared = makeCuts('shares');
    for (const result of [plain, heated, shared]) {
      expect(CutsSchema.safeParse(result).success).toBe(true);
    }
    expect(plain.rooms[0]?.constructions[0]?.remarks).toEqual([]);
    const remark = heated.rooms[0]?.constructions[0]?.remarks[0];
    expect(remark?.severity).toBe('PROBLEM');
    expect(remark?.replacement?.productId).toBe(productIds.tile);
    const shares = shared.rooms[0]?.constructions.map((item) => item.areaShare);
    expect(shares).toEqual([60, 40]);
  });

  it('builds a version view with cuts and risks', () => {
    const view = makeCutsVersionView();
    expect(CutsSchema.safeParse(view.cuts).success).toBe(true);
    expect(view.risks?.length).toBeGreaterThan(0);
    expect(makeVersionView().cuts).toBeUndefined();
  });

  it('keeps the cuts version view lines in step with its cuts', () => {
    const view = makeCutsVersionView();
    const lineIds = new Set(view.lines.map((line) => line.id));
    const layers = (view.cuts?.rooms ?? []).flatMap((room) =>
      room.constructions.flatMap((construction) => construction.layers),
    );
    const sources = layers.flatMap((layer) => layer.sources);
    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) {
      expect(lineIds).toContain(source.lineId);
      if (source.component) {
        const parts = view.lines.find(
          (line) => line.id === source.lineId,
        )?.components;
        expect(parts?.map((part) => part.kind)).toContain(source.component);
      }
    }
    expect(sources.some((source) => source.component === 'ACCESSORY')).toBe(
      true,
    );
    expect(view.accessories.laminate_underlay).toBe('Laminate underlay');
    expect(
      view.lines.find((line) => line.id === 'MATERIALS:bath:cat-floor')
        ?.productId,
    ).toBe(productIds.laminate);
    expect(view.totals.usdCents).toBe(
      view.lines.reduce((sum, line) => sum + line.amountCents, 0),
    );
  });
});

describe('element fixtures', () => {
  const catalog = makeElementCatalog();
  const layouts = [
    ['bedroom', bedroomLayoutInput, makeBedroomLayout],
    ['bathroom', bathroomLayoutInput, makeBathroomLayout],
    ['living room', livingRoomLayoutInput, makeLivingRoomLayout],
    ['tight room', tightRoomLayoutInput, makeTightRoomLayout],
  ] as const;

  it('parses the element catalog with the engine schema', () => {
    expect(ElementCatalogSchema.safeParse(catalog).success).toBe(true);
    expect(catalog.types.map((type) => type.id)).toEqual(
      Object.values(elementTypeIds),
    );
    expect(makeElementCatalog({ version: 'ff' }).version).toBe('ff');
  });

  it.each(layouts)('matches the engine for the %s', (_, input, makeLayout) => {
    const { roomTypeCode, room, elements } = input;
    const layout = makeLayout();

    expect(RoomLayoutSchema.safeParse(layout).success).toBe(true);
    expect(withDefaultSwing(layout)).toEqual(
      layoutRoom({
        room,
        elements: resolveRoomElements({ roomTypeCode, elements }, catalog),
        catalog,
      }),
    );
  });

  it('matches the engine for the pinned room', () => {
    const { roomTypeCode, room, elements } = pinnedRoomLayoutInput;
    const layout = makePinnedRoomLayout();

    expect(RoomLayoutSchema.safeParse(layout).success).toBe(true);
    expect(layout).toEqual(
      layoutRoom({
        room,
        elements: resolveRoomElements({ roomTypeCode, elements }, catalog),
        catalog,
      }),
    );
  });

  it('keeps the earlier layouts without a swing', () => {
    for (const [, , makeLayout] of layouts) {
      for (const opening of makeLayout().openings) {
        expect(opening).not.toHaveProperty('swing');
      }
    }
  });

  it('starts every layout input from the default set of its room type', () => {
    for (const [, { roomTypeCode, elements }] of layouts) {
      expect(elements.filter((item) => item.origin === 'DEFAULT')).toEqual(
        resolveRoomElements({ roomTypeCode }, catalog),
      );
    }
  });

  it('leaves an element out of the tight room', () => {
    expect(makeTightRoomLayout().skipped).toHaveLength(1);
  });
});
