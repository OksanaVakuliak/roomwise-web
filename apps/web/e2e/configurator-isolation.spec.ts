import { expect, type Page, test } from '@playwright/test';
import {
  calculationIds,
  makeFullRoomsDraft,
  makeVersionView,
} from '@/test/fixtures';
import { seedDraft } from './draft';
import { createMockStore, installMockApi, isLive, loginAs } from './mock-api';

const ADMIN_MARKERS = ['/api/v1/admin', 'features/admin'];
const DND_MARKERS = ['DndDescribedBy', '@dnd-kit'];

function collectScripts(page: Page) {
  const urls = new Set<string>();
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') {
      urls.add(response.url());
    }
  });
  return urls;
}

async function markersIn(page: Page, urls: Set<string>, markers: string[]) {
  const hits: string[] = [];
  for (const url of urls) {
    const body = await (await page.request.get(url)).text();
    const found = markers.filter((marker) => body.includes(marker));
    if (found.length > 0) hits.push(`${new URL(url).pathname}: ${found}`);
  }
  return hits;
}

test.beforeEach(() => {
  test.skip(isLive(), 'relies on the mocked api');
});

test('configurator pages load no admin or drag-and-drop code', async ({
  page,
}) => {
  const locale = test.info().project.name;
  const store = createMockStore();
  store.calculations.set(calculationIds.publicId, makeVersionView());
  await installMockApi(page.context(), store);
  await seedDraft(
    page,
    makeFullRoomsDraft({ step: 'result', furthestStep: 'result' }),
  );
  const scripts = collectScripts(page);

  for (const path of [
    'configurator/object',
    'configurator/engineering',
    'configurator/style',
    'configurator/interior',
    'configurator/result',
    `calculations/${calculationIds.publicId}`,
  ]) {
    await page.goto(`/${locale}/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
  }

  expect(scripts.size).toBeGreaterThan(0);
  expect(
    [...scripts].filter((url) => /admin|dnd-kit/i.test(url)),
    'script urls',
  ).toEqual([]);
  expect(
    await markersIn(page, scripts, [...ADMIN_MARKERS, ...DND_MARKERS]),
    'script contents',
  ).toEqual([]);
});

test('the same markers do find the admin and drag-and-drop chunks', async ({
  page,
}) => {
  const locale = test.info().project.name;
  await installMockApi(page.context());
  await loginAs(page, 'admin');
  const scripts = collectScripts(page);

  await page.goto(`/${locale}/admin/styles`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(await markersIn(page, scripts, ADMIN_MARKERS)).not.toEqual([]);
  expect(await markersIn(page, scripts, DND_MARKERS)).not.toEqual([]);
});
