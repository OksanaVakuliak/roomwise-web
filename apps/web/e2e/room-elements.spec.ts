import { expect, type Page, test } from '@playwright/test';
import { layoutRoom, resolveRoomElements } from '@roomwise/calc-engine';
import { makeElementCatalog, makeInteriorDraft } from '@/test/fixtures';
import { seedDraft } from './draft';
import { allowSoftwareWebGl } from './fixtures/webgl';
import { catalogs, type Locale, templateToRegExp } from './keyboard';
import { createMockStore, installMockApi, isLive } from './mock-api';

type Size = { lengthM: number; widthM: number; heightM: number };

const BEDROOM: Size = { lengthM: 4, widthM: 3.5, heightM: 2.7 };
const TIGHT: Size = { lengthM: 1, widthM: 1, heightM: 2.2 };

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

const scene = (page: Page) => page.locator('[data-openings]').first();

async function openBedroom(page: Page, size: Size) {
  const locale = test.info().project.name as Locale;
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(page, {
    ...draft,
    rooms: [{ ...first, ...size, roomTypeCode: 'BEDROOM' }, ...rest],
  });
  await allowSoftwareWebGl(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/${locale}/configurator/interior`);
  const messages = catalogs[locale];
  await expect(
    page.getByRole('button', { name: messages.RoomPreview.reset }),
  ).toBeEnabled();
  return messages;
}

test.describe('room elements in 3D', () => {
  test.skip(isLive(), 'relies on the mocked catalog');

  test('keeps the door and the window when the wall material changes', async ({
    page,
  }) => {
    await installMockApi(page.context());
    const messages = await openBedroom(page, BEDROOM);
    await expect(scene(page)).toHaveAttribute('data-openings', '2');

    await page.getByRole('tab', { name: messages.Surface.WALLS }).click();
    await page
      .getByRole('button', {
        name: templateToRegExp(messages.ProductShowcase.chooseLabel),
        pressed: false,
      })
      .first()
      .click();

    await expect(scene(page)).toHaveAttribute('data-openings', '2');
    await expect(page.locator('canvas').first()).toBeVisible();
  });

  test('leaves out what does not fit a tight room', async ({ page }) => {
    const catalog = makeElementCatalog();
    const { openings, skipped } = layoutRoom({
      room: TIGHT,
      elements: resolveRoomElements({ roomTypeCode: 'BEDROOM' }, catalog),
      catalog,
    });
    expect(skipped.length).toBeGreaterThan(0);
    await installMockApi(page.context());
    await openBedroom(page, TIGHT);

    await expect(scene(page)).toHaveAttribute(
      'data-openings',
      String(openings.length),
    );
  });

  test('shows a plain room and the estimate without the element catalog', async ({
    page,
  }) => {
    await installMockApi(page.context(), {
      ...createMockStore(),
      elements: 'error',
    });
    const failed = page.waitForResponse(
      (response) =>
        response.url().endsWith('/public/elements') &&
        response.status() === 500,
    );
    const messages = await openBedroom(page, BEDROOM);
    await failed;

    await expect(scene(page)).toHaveAttribute('data-openings', '0');
    await expect(page.locator('canvas').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: messages.CostPanel.base }).first(),
    ).toBeVisible();
    await expect(page.getByText(messages.CostPanel.errorTitle)).toHaveCount(0);
  });
});
