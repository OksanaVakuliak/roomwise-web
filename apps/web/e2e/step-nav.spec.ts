import { expect, test } from '@playwright/test';
import { makeFullRoomsDraft } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const CASES = [
  { step: 'interior', width: 780, textScale: '100%' },
  { step: 'interior', width: 1040, textScale: '100%' },
  { step: 'interior', width: 1040, textScale: '150%' },
  { step: 'interior', width: 320, textScale: '200%' },
  { step: 'result', width: 320, textScale: '200%' },
] as const;

test.describe('step navigation', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  for (const { step, width, textScale } of CASES) {
    test(`keeps ${step} buttons inside the panel without splitting words at ${width}px with ${textScale} text`, async ({
      page,
    }) => {
      const locale = test.info().project.name as Locale;
      const messages = catalogs[locale].Configurator;
      await installMockApi(page.context());
      await seedDraft(
        page,
        makeFullRoomsDraft({ step: 'result', furthestStep: 'result' }),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/${locale}/configurator/${step}`);
      await page.addStyleTag({ content: `html { font-size: ${textScale}; }` });

      const labels = [
        messages.back,
        step === 'result' ? messages.startOver : messages.next,
      ];
      for (const label of labels) {
        const button = page.getByRole('button', { name: label, exact: true });
        await expect(button).toBeVisible();
        const { lines, overflow } = await button.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const panel = element.parentElement?.getBoundingClientRect();
          const box = element.getBoundingClientRect();
          return {
            lines: range.getClientRects().length,
            overflow: panel ? Math.round(box.right - panel.right) : 0,
          };
        });
        expect(lines, `"${label}" is split inside a word`).toBeLessThanOrEqual(
          label.split(' ').length,
        );
        expect(overflow, `"${label}" runs past the panel`).toBeLessThanOrEqual(
          0,
        );
      }
    });
  }
});
