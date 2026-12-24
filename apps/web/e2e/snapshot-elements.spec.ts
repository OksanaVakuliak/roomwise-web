import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  calculationIds,
  makeElementsVersionView,
  makeVersionView,
} from '@/test/fixtures';
import { allowSoftwareWebGl } from './fixtures/webgl';
import { catalogs, escapeRegExp, type Locale } from './keyboard';
import { createMockStore, installMockApi, isLive } from './mock-api';

const path = `calculations/${calculationIds.publicId}`;

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });
test.skip(isLive(), 'relies on the mocked snapshot');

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
