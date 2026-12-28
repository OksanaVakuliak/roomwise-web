import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { DRAFT_VERSION } from '@/lib/draft/migrate';
import { DRAFT_STORAGE_KEY } from '@/stores/draft';
import {
  calculationIds,
  elementTypeIds,
  makeElementsVersionView,
  makeInteriorDraft,
  makePlacedVersionView,
  makeVersionView,
  pinnedRoomLayoutInput,
} from '@/test/fixtures';
import { allowSoftwareWebGl } from './fixtures/webgl';
import { catalogs, escapeRegExp, type Locale } from './keyboard';
import { createMockStore, installMockApi, isLive } from './mock-api';

const path = `calculations/${calculationIds.publicId}`;

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });
test.skip(isLive(), 'relies on the mocked snapshot');

async function seedPlacedDraft(page: Page) {
  const draft = makeInteriorDraft({ step: 'result', furthestStep: 'result' });
  const [first, ...others] = draft.rooms;
  const { elements } = pinnedRoomLayoutInput;
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    DRAFT_STORAGE_KEY,
    JSON.stringify({
      state: { ...draft, rooms: [{ ...first, elements }, ...others] },
      version: DRAFT_VERSION,
    }),
  ] as const);
}

const storedElements = (page: Page) =>
  page.evaluate((key) => {
    const { state } = JSON.parse(localStorage.getItem(key) ?? '{}');
    return state?.rooms[0]?.elements;
  }, DRAFT_STORAGE_KEY);

const planOf = (page: Page) =>
  page.locator('button svg:has([data-contour])').first();

async function planMarkup(page: Page) {
  await expect(planOf(page).locator('[data-opening]')).toHaveCount(2);
  return planOf(page).innerHTML();
}

test('keeps the placed openings from the draft to the link and back', async ({
  page,
  browser,
}) => {
  const locale = test.info().project.name as Locale;
  const messages = catalogs[locale];
  const { elements } = pinnedRoomLayoutInput;
  const arrange = { name: messages.RoomElements.arrange };
  const store = await installMockApi(page.context());
  await seedPlacedDraft(page);

  await page.goto(`/${locale}/configurator/interior`);
  const draftPlan = await planMarkup(page);

  await page.goto(`/${locale}/configurator/result`);
  const saving = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      new URL(request.url()).pathname.endsWith('/public/calculations'),
  );
  await page
    .getByRole('button', { name: messages.SaveCalculation.save })
    .click();
  const body = (await saving).postDataJSON();
  const sent = body.configuration.rooms[0].elements;
  expect(sent).toEqual(elements);
  await expect(
    page.getByRole('link', { name: messages.SavedLink.open }),
  ).toBeVisible();

  const version = makePlacedVersionView(sent);
  store.calculations.set(calculationIds.publicId, version);
  const fresh = await browser.newContext({
    locale,
    viewport: page.viewportSize(),
  });
  await installMockApi(fresh, store);
  const reader = await fresh.newPage();
  await allowSoftwareWebGl(reader);
  await reader.goto(`/${locale}/${path}`);
  expect(await planMarkup(reader)).toBe(draftPlan);

  const nameOf = (id: string) =>
    version.elements?.types.find((type) => type.id === id)?.name[locale] ??
    'missing';
  const scene = reader.locator('[data-openings]').first();
  for (const size of [
    `${nameOf(elementTypeIds.DOOR_INTERIOR)} 90 × 210`,
    `${nameOf(elementTypeIds.WINDOW)} 120 × 140`,
  ]) {
    await expect(scene).toHaveAccessibleDescription(
      new RegExp(escapeRegExp(size)),
    );
  }
  await expect(reader.getByRole('button', arrange)).toHaveCount(0);

  await reader
    .getByRole('button', { name: messages.CalculationPage.edit.action })
    .click();
  await expect(reader).toHaveURL(/\/configurator\/result$/);
  await expect.poll(() => storedElements(reader)).toEqual(elements);
  await reader.goto(`/${locale}/configurator/interior`);
  expect(await planMarkup(reader)).toBe(draftPlan);
  await fresh.close();
});

test('shows the saved elements of every room without the element catalog', async ({
  page,
}) => {
  const locale = test.info().project.name as Locale;
  const messages = catalogs[locale];
  const store = createMockStore();
  const version = makeElementsVersionView();
  for (const type of version.elements?.types ?? []) {
    type.name[locale] = `${type.name[locale]} 7`;
  }
  store.calculations.set(calculationIds.publicId, version);
  await installMockApi(page.context(), store);
  await allowSoftwareWebGl(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto(`/${locale}/${path}`);
  const section = page.getByRole('region', {
    name: messages.CalculationPage.roomsTitle,
    exact: true,
  });
  const reset = section.getByRole('button', {
    name: messages.RoomPreview.reset,
  });
  const scene = section.locator('[data-openings]').first();
  await expect(reset).toBeEnabled();
  await expect(scene).toHaveAttribute('data-openings', '2');
  const door = version.elements?.types.find(
    (type) => type.kind === 'DOOR_INTERIOR',
  );
  await expect(scene).toHaveAccessibleDescription(
    new RegExp(escapeRegExp(door?.name[locale] ?? 'missing')),
  );

  await section
    .getByRole('group', { name: messages.CalculationPage.roomsTitle })
    .getByRole('button')
    .nth(1)
    .click();
  await expect(scene).toHaveAttribute('data-openings', '1');
  await page.waitForLoadState('networkidle');
  expect(requests.filter((url) => url.includes('/public/elements'))).toEqual(
    [],
  );

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test('lets the page scroll over the scene until it is expanded', async ({
  page,
}) => {
  const locale = test.info().project.name as Locale;
  const messages = catalogs[locale];
  const store = createMockStore();
  store.calculations.set(calculationIds.publicId, makeElementsVersionView());
  await installMockApi(page.context(), store);
  await allowSoftwareWebGl(page);
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(`/${locale}/${path}`);
  await expect(
    page.getByRole('button', { name: messages.RoomPreview.reset }),
  ).toBeEnabled();
  const canvas = page.locator('[data-openings] canvas');
  const scrollTop = () => page.evaluate(() => window.scrollY);

  await canvas.scrollIntoViewIfNeeded();
  await canvas.hover();
  await expect(canvas).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  const before = await scrollTop();
  await page.mouse.wheel(0, 200);
  await expect.poll(scrollTop).toBeGreaterThan(before);

  await page.getByRole('button', { name: messages.RoomPreview.expand }).click();
  await expect(canvas).toHaveCSS('touch-action', 'none');
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  const edit = page.getByRole('button', {
    name: messages.CalculationPage.edit.action,
  });
  const takesFocus = () =>
    edit.evaluate((button: HTMLElement) => {
      button.focus();
      return document.activeElement === button;
    });
  expect(await takesFocus()).toBe(false);

  await page.keyboard.press('Escape');
  await expect.poll(takesFocus).toBe(true);
});

test('opens a snapshot saved before elements without the rooms section', async ({
  page,
}) => {
  const locale = test.info().project.name as Locale;
  const messages = catalogs[locale];
  const store = createMockStore();
  store.calculations.set(calculationIds.publicId, makeVersionView());
  await installMockApi(page.context(), store);

  await page.goto(`/${locale}/${path}`);
  await expect(
    page.getByRole('button', { name: messages.CalculationPage.edit.action }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', {
      name: messages.CalculationPage.roomsTitle,
      exact: true,
    }),
  ).toHaveCount(0);
});
