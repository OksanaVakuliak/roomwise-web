import { expect, type Page, test } from '@playwright/test';
import { makeInteriorDraft, makePricingWithWallCuts } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';
import { overflowOf } from './overflow';

const NARROW = { width: 320, height: 640 };

async function setup(page: Page) {
  await installMockApi(page.context());
  await page.route('**/api/v1/public/pricing-data', (route) =>
    route.fulfill({ json: makePricingWithWallCuts() }),
  );
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(page, {
    ...draft,
    rooms: [{ ...first, heatedFloor: false }, ...rest],
  });
}

const cutOf = (page: Page, title: string) =>
  page.getByRole('region', { name: title });

test.describe('wall and ceiling construction cuts', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  test('follows the category tab and never shows drafting letters', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/${locale}/configurator/interior`);

    await expect(cutOf(page, messages.Cut.title)).toBeVisible();

    await page.getByRole('tab', { name: messages.Surface.WALLS }).click();
    const walls = cutOf(page, messages.Cut.titleWalls);
    await expect(walls).toBeVisible();
    await expect(walls.locator('li[data-kind="new"]').first()).toBeVisible();
    await expect(cutOf(page, messages.Cut.title)).toHaveCount(0);
    await expect(
      page.getByRole('group', { name: messages.Cut.switchLabel }),
    ).toHaveCount(0);

    await page.getByRole('tab', { name: messages.Surface.CEILING }).click();
    await expect(cutOf(page, messages.Cut.titleCeiling)).toBeVisible();
    await expect(cutOf(page, messages.Cut.titleWalls)).toHaveCount(0);

    await page.getByRole('tab', { name: messages.Surface.FLOOR }).click();
    await expect(cutOf(page, messages.Cut.title)).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/[АБВ]\s?–\s?[АБВ]/);
  });

  test('has no horizontal overflow at 320px on every construction', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page);
    await page.setViewportSize(NARROW);
    await page.goto(`/${locale}/configurator/interior`);

    const tabs: [string, string][] = [
      [messages.Surface.FLOOR, messages.Cut.title],
      [messages.Surface.WALLS, messages.Cut.titleWalls],
      [messages.Surface.CEILING, messages.Cut.titleCeiling],
    ];
    for (const [tab, title] of tabs) {
      await page
        .getByRole('button', { name: messages.ChosenList.openPicker })
        .first()
        .click();
      await page.getByRole('dialog').getByRole('tab', { name: tab }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: messages.InteriorStep.closePicker })
        .first()
        .click();
      await expect(cutOf(page, title)).toBeVisible();
      const { scrollWidth, clientWidth, offenders } = await overflowOf(page);
      expect(
        scrollWidth,
        `overflowing elements: ${offenders.join('; ')}`,
      ).toBeLessThanOrEqual(clientWidth);
    }
  });
});
