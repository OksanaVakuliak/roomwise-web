import { validateFormula } from '@roomwise/calc-engine';
import { describe, expect, it } from 'vitest';
import {
  adminErrors,
  makeAdminCategories,
  makeAdminCoefficients,
  makeAdminCompatibilityRules,
  makeAdminLayerTemplates,
  makeAdminLeads,
  makeAdminMaterialTypes,
  makeAdminMe,
  makeAdminProducts,
  makeAdminRoomTypes,
  makeAdminRules,
  makeAdminStyle,
  makeAdminStylePair,
  makeDemoMe,
  makeStaleExchangeRate,
} from './index';

describe('admin fixtures', () => {
  it('distinguishes the admin from the demo user', () => {
    expect(makeAdminMe().sandbox).toBeNull();
    expect(makeDemoMe().isDemo).toBe(true);
    expect(makeDemoMe().sandbox?.nextResetAt).toBeTruthy();
  });

  it('covers seven room types and every surface', () => {
    expect(makeAdminRoomTypes().items).toHaveLength(7);
    const surfaces = new Set(
      makeAdminCategories().items.map((category) => category.surface),
    );
    expect([...surfaces].sort()).toEqual(['CEILING', 'FLOOR', 'NONE', 'WALLS']);
    expect(makeAdminMaterialTypes().items.length).toBeGreaterThan(1);
  });

  it('keeps product and style references consistent', () => {
    const products = makeAdminProducts().items;
    const productIds = products.map((product) => product.id);
    const categoryIds = makeAdminCategories().items.map((item) => item.id);
    const roomTypeIds = makeAdminRoomTypes().items.map((item) => item.id);
    expect(new Set(productIds).size).toBe(productIds.length);
    for (const product of products) {
      expect(categoryIds).toContain(product.categoryId);
    }
    for (const style of [
      makeAdminStyle(),
      makeAdminStyle({ pairs: [makeAdminStylePair()] }),
    ]) {
      for (const pair of style.pairs) {
        expect(
          pair.productId === null || productIds.includes(pair.productId),
        ).toBe(true);
        expect(categoryIds).toContain(pair.categoryId);
        expect(roomTypeIds).toContain(pair.roomTypeId);
      }
    }
  });

  it('covers every rule level, a base component and an orphan', () => {
    const { items } = makeAdminRules();
    expect(new Set(items.map((rule) => rule.level)).size).toBe(4);
    expect(items.some((rule) => rule.baseComponent)).toBe(true);
    expect(items.some((rule) => rule.orphaned)).toBe(true);
  });

  it('keeps every rule formula valid for the calc engine', () => {
    const coefficientKeys = makeAdminCoefficients().items.map(({ key }) => key);
    for (const rule of makeAdminRules().items) {
      const formulas = [
        ['quantity', rule.quantityFormula],
        ['cost', rule.costFormula],
        ['labor', rule.laborFormula],
      ] as const;
      for (const [kind, source] of formulas) {
        if (source === null) continue;
        expect(
          validateFormula({ level: rule.level, kind, source, coefficientKeys })
            .errors,
        ).toEqual([]);
      }
      expect(rule.quantityFormula === null).toBe(
        rule.level === 'OBJECT' || rule.level === 'SURFACE',
      );
    }
  });

  it('references existing rules from coefficients', () => {
    const ruleIds = makeAdminRules().items.map((rule) => rule.id);
    for (const coefficient of makeAdminCoefficients().items) {
      for (const usage of coefficient.usedBy) {
        expect(ruleIds).toContain(usage.ruleId);
      }
    }
  });

  it('keeps cuts fixtures consistent with the catalog', () => {
    const templates = makeAdminLayerTemplates().items;
    const rules = makeAdminCompatibilityRules().items;
    const categoryIds = makeAdminCategories().items.map((item) => item.id);
    const materialTypeIds = makeAdminMaterialTypes().items.map(
      (item) => item.id,
    );
    expect(new Set(templates.map((item) => item.id)).size).toBe(
      templates.length,
    );
    expect(templates.some((item) => item.status === 'DRAFT')).toBe(true);
    expect(rules.some((rule) => !rule.enabled)).toBe(true);
    expect(rules.map((rule) => rule.sortOrder)).toEqual([0, 1, 2]);
    for (const { categoryId, materialTypeId } of [
      ...templates,
      ...rules.map((rule) => rule.subject),
    ]) {
      expect(categoryId == null || categoryIds.includes(categoryId)).toBe(true);
      expect(
        materialTypeId == null || materialTypeIds.includes(materialTypeId),
      ).toBe(true);
    }
  });

  it('covers every lead status with masked values', () => {
    const { items } = makeAdminLeads();
    expect(new Set(items.map((lead) => lead.status)).size).toBe(5);
    expect(items.some((lead) => lead.masked)).toBe(true);
  });

  it('marks the stale rate and builds error envelopes', () => {
    expect(makeStaleExchangeRate().staleSince).toBeTruthy();
    expect(adminErrors.staleRevision().body.error.code).toBe('STALE_REVISION');
    expect(adminErrors.validation().body.error.fields?.length).toBeGreaterThan(
      0,
    );
  });
});
