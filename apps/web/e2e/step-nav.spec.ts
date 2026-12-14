import { expect, test } from '@playwright/test';
import { makeInteriorDraft } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const NARROWEST_PANELS = [780, 1040];
const TEXT_SCALES = ['100%', '150%'];

test.describe('step navigation', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  for (const width of NARROWEST_PANELS) {
    for (const textScale of TEXT_SCALES) {
      test(`keeps button labels whole and inside the panel at ${width}px with ${textScale} text`, async ({
        page,
      }) => {
        const locale = test.info().project.name as Locale;
        const messages = catalogs[locale];
        await installMockApi(page.context());
        await seedDraft(page, makeInteriorDraft());
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/configurator/interior`);
        await page.addStyleTag({
          content: `html { font-size: ${textScale}; }`,
        });

        for (const label of [
          messages.Configurator.back,
          messages.Configurator.next,
        ]) {
          const button = page.getByRole('button', { name: label, exact: true });
          await expect(button).toBeVisible();
          const { lines, overflow } = await button.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const nav = element.parentElement?.getBoundingClientRect();
            const box = element.getBoundingClientRect();
            return {
              lines: range.getClientRects().length,
              overflow: nav ? Math.round(box.right - nav.right) : 0,
            };
          });
          expect(lines, `"${label}" is split across lines`).toBe(1);
          expect(
            overflow,
            `"${label}" runs past the panel`,
          ).toBeLessThanOrEqual(0);
        }
      });
    }
  }
});
