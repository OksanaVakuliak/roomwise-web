import { expect, type Page, test } from '@playwright/test';
import { makeInteriorDraft, makePricingData, makeStamp } from '@/test/fixtures';
import { saveButton, toast } from './admin-helpers';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive, loginAs, type MockStore } from './mock-api';
import { overflowOf } from './overflow';

const TEMPLATE_ID = 'lt-floor';
const RULE_ID = 'cr-heated-floor';
const MOBILE = { width: 390, height: 844 };

const locale = () => test.info().project.name as Locale;
const messages = () => catalogs[locale()];

function makeBasePricing() {
  const data = makePricingData();
  return {
    ...data,
    options: data.options.map((option) =>
      option.code === 'HEATED_FLOOR'
        ? { ...option, roomTypeCodes: [...option.roomTypeCodes, 'LIVING_ROOM'] }
        : option,
    ),
  };
}

function seedCutsState(store: MockStore) {
  const base = makeBasePricing();
  store.admin.layerTemplates = (base.layerTemplates ?? []).map((template) => ({
    ...template,
    status: 'PUBLISHED' as const,
    ...makeStamp(),
  }));
  store.admin.compatibilityRules = (base.compatibilityRules ?? []).map(
    (rule) => ({ ...rule, enabled: true, ...makeStamp() }),
  );
}

function publicPricing(store: MockStore) {
  return {
    ...makeBasePricing(),
    layerTemplates: store.admin.layerTemplates
      .filter((template) => template.status === 'PUBLISHED')
      .map(
        ({ status, revision, updatedAt, updatedBy, ...template }) => template,
      ),
    compatibilityRules: [...store.admin.compatibilityRules]
      .filter((rule) => rule.enabled)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ enabled, revision, updatedAt, updatedBy, ...rule }) => rule),
  };
}

async function setup(page: Page) {
  const store = await installMockApi(page.context());
  seedCutsState(store);
  await page
    .context()
    .route('**/api/v1/public/pricing-data', (route) =>
      route.fulfill({ json: publicPricing(store) }),
    );
  await loginAs(page, 'admin');
  return store;
}

async function openVisitor(page: Page) {
  const visitor = await page.context().newPage();
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(visitor, {
    ...draft,
    rooms: [{ ...first, heatedFloor: true }, ...rest],
  });
  await visitor.goto(`/${locale()}/configurator/interior`);
  return visitor;
}

const totalPattern = () => {
  const source = messages().Cut.total.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  return new RegExp(
    source.replace('{mm, number}', '([\\d\\s\\u00a0\\u202f.,]+)'),
  );
};

async function totalMm(page: Page) {
  const cut = page.getByRole('region', { name: messages().Cut.title });
  await expect(cut).toContainText(totalPattern());
  const match = (await cut.innerText()).match(totalPattern());
  return Number((match?.[1] ?? '').replace(/[\s  .,]/g, ''));
}

const remark = (page: Page) =>
  page
    .getByRole('list', { name: messages().CutRemarks.label })
    .getByTestId('cut-remark');

test.beforeEach(async () => {
  test.skip(isLive(), 'relies on the mocked admin api');
});

test.describe('admin cuts reach the configurator', () => {
  test('a changed layer thickness shows in the visitor cut', async ({
    page,
  }) => {
    const { form } = messages().AdminCuts.templates;
    await setup(page);

    const visitor = await openVisitor(page);
    const before = await totalMm(visitor);

    await page.goto(`/${locale()}/admin/cuts/layer-templates/${TEMPLATE_ID}`);
    const underlay = page.getByRole('group', {
      name: form.layerGroup.replace('{n}', '2'),
    });
    const thickness = underlay.getByLabel(new RegExp(`^${form.thickness}`));
    await expect(thickness).toHaveValue('2');
    await thickness.fill('7');
    await saveButton(page).click();
    await expect(toast(page, messages().Admin.form.saved)).toBeVisible();

    await visitor.reload();
    expect(await totalMm(visitor)).toBe(before + 5);
  });

  test('a disabled compatibility rule drops its note', async ({ page }) => {
    const { list } = messages().AdminCuts.compatibility;
    const store = await setup(page);
    const rule = store.admin.compatibilityRules.find(
      (item) => item.id === RULE_ID,
    );
    const title = rule?.message[locale()].title ?? '';

    const visitor = await openVisitor(page);
    await expect(remark(visitor)).toContainText(title);

    await page.goto(`/${locale()}/admin/cuts/compatibility-rules`);
    const toggle = page.getByRole('switch', {
      name: list.toggle.replace('{name}', title),
    });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();

    await visitor.reload();
    await expect(
      visitor.getByRole('region', { name: messages().Cut.title }),
    ).toBeVisible();
    await expect(remark(visitor)).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toBeChecked();
    await visitor.reload();
    await expect(remark(visitor)).toContainText(title);
  });
});

test.describe('cuts editors on a phone', () => {
  test.use({ viewport: MOBILE });

  for (const path of [
    `/admin/cuts/layer-templates/${TEMPLATE_ID}`,
    `/admin/cuts/compatibility-rules/${RULE_ID}`,
  ]) {
    test(`${path} has no horizontal scroll`, async ({ page }) => {
      await setup(page);
      await page.goto(`/${locale()}${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(saveButton(page)).toBeVisible();
      const { scrollWidth, clientWidth, offenders } = await overflowOf(page);
      expect(
        scrollWidth,
        `overflowing elements: ${offenders.join('; ')}`,
      ).toBeLessThanOrEqual(clientWidth);
    });
  }
});
