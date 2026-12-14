import { expect, test } from '@playwright/test';
import { makeInteriorDraft } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const NARROWEST_PANELS = [780, 1040];

test.describe('step navigation', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  for (const width of NARROWEST_PANELS) {
    test(`keeps button labels whole at ${width}px on the interior step`, async ({
      page,
    }) => {
      const locale = test.info().project.name as Locale;
      const messages = catalogs[locale];
      await installMockApi(page.context());
      await seedDraft(page, makeInteriorDraft());
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/${locale}/configurator/interior`);

      for (const label of [
        messages.Configurator.back,
        messages.Configurator.next,
      ]) {
        const button = page.getByRole('button', { name: label, exact: true });
        await expect(button).toBeVisible();
        const lines = await button.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getClientRects().length;
        });
        expect(lines, `"${label}" is split across lines`).toBe(1);
      }
    });
  }
});
