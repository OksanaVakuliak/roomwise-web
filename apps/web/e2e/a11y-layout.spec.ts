import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { ROOM_NAME_MAX } from '@/lib/draft/schema';
import { THEME_STORAGE_KEY } from '@/lib/theme/constants';
import {
  adminIds,
  calculationIds,
  type DraftV1,
  makeDraftRoom,
  makeElementsVersionView,
  makeFullRoomsDraft,
  makeInteriorDraft,
  makePricingData,
} from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { createMockStore, installMockApi, isLive, loginAs } from './mock-api';

const NARROW = { width: 320, height: 640 };
const LONG_NAME = 'Extra long room name that fills the whole field width';
const { limits } = makePricingData();

const pages = [
  { name: 'object', path: '/configurator/object' },
  { name: 'engineering', path: '/configurator/engineering' },
  { name: 'style', path: '/configurator/style' },
  { name: 'interior', path: '/configurator/interior' },
  { name: 'result', path: '/configurator/result' },
  { name: 'snapshot', path: `/calculations/${calculationIds.publicId}` },
] as const;

const themes = ['light', 'dark'] as const;

const modes = [
  { name: '320px', textScale: '100%', fontPx: '16px' },
  { name: '320px at 200% text', textScale: '200%', fontPx: '32px' },
] as const;

const extremeDraft = () => {
  const draft = makeFullRoomsDraft({
    step: 'result',
    furthestStep: 'result',
  });
  return {
    ...draft,
    object: { ...draft.object, totalAreaSqm: limits.totalAreaSqm.max },
    rooms: Array.from({ length: limits.rooms.max }, (_, index) =>
      makeDraftRoom({
        ...draft.rooms[index],
        name: `${index + 1}. ${LONG_NAME}`.padEnd(ROOM_NAME_MAX, 'x'),
        lengthM: limits.roomSideM.max,
        widthM: limits.roomSideM.max,
        heightM: limits.roomHeightM.max,
      }),
    ),
  };
};

async function seed(
  page: Page,
  theme: (typeof themes)[number],
  draft: DraftV1,
) {
  await page.addInitScript(
    ([themeKey, mode]) => {
      window.localStorage.setItem(themeKey, mode);
    },
    [THEME_STORAGE_KEY, theme] as const,
  );
  await seedDraft(page, draft);
}

function makeHeatedCutDraft() {
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  return { ...draft, rooms: [{ ...first, heatedFloor: true }, ...rest] };
}

async function openInteriorWithCut(
  page: Page,
  theme: (typeof themes)[number],
  locale: Locale,
) {
  const messages = catalogs[locale];
  const data = makePricingData();
  const pricing = {
    ...data,
    options: data.options.map((option) =>
      option.code === 'HEATED_FLOOR'
        ? { ...option, roomTypeCodes: [...option.roomTypeCodes, 'LIVING_ROOM'] }
        : option,
    ),
  };
  await installMockApi(page.context());
  await page.route('**/api/v1/public/pricing-data', (route) =>
    route.fulfill({ json: pricing }),
  );
  await seed(page, theme, makeHeatedCutDraft());
  await page.goto(`/${locale}/configurator/interior`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(
    page.getByRole('region', { name: messages.Cut.title }),
  ).toBeVisible();
  await expect(page.getByText(messages.HeatedFloorNote.text)).toBeVisible();
  await expect(
    page
      .getByRole('list', { name: messages.CutRemarks.label })
      .getByTestId('cut-remark'),
  ).toBeVisible();
  await page.waitForLoadState('networkidle');
}

async function overflowOf(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const limit = root.clientWidth;
    const clippedByAncestor = (element: Element) => {
      for (
        let parent = element.parentElement;
        parent && parent !== document.body;
        parent = parent.parentElement
      ) {
        const { overflowX } = getComputedStyle(parent);
        if (overflowX !== 'visible') return true;
      }
      return false;
    };
    const offenders = [...document.body.querySelectorAll('*')]
      .filter((element) => !clippedByAncestor(element))
      .map((element) => ({
        element,
        right: Math.round(element.getBoundingClientRect().right),
      }))
      .filter(({ right }) => right > limit)
      .slice(0, 5)
      .map(
        ({ element, right }) =>
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)} in ${String(element.parentElement?.className).slice(0, 60)} "${(element.textContent ?? '').slice(0, 30)}" right=${right}`,
      );
    const clipped = [...document.body.querySelectorAll('*')]
      .filter((element) => {
        const { overflowX } = getComputedStyle(element);
        return (
          (overflowX === 'hidden' || overflowX === 'clip') &&
          element.tagName !== 'INPUT' &&
          element.clientWidth > 1 &&
          element.scrollWidth > element.clientWidth + 1
        );
      })
      .slice(0, 5)
      .map(
        (element) =>
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)}`,
      );
    return {
      scrollWidth: root.scrollWidth,
      clientWidth: limit,
      offenders,
      clipped,
    };
  });
}

for (const theme of themes) {
  for (const mode of modes) {
    for (const target of pages) {
      test(`${target.name} in ${theme} theme has no horizontal overflow at ${mode.name}`, async ({
        page,
      }) => {
        test.skip(isLive(), 'relies on the mocked snapshot');
        const locale = test.info().project.name;
        const store = createMockStore();
        store.calculations.set(
          calculationIds.publicId,
          makeElementsVersionView(),
        );
        await installMockApi(page.context(), store);
        await seed(page, theme, extremeDraft());
        await page.setViewportSize(NARROW);

        await page.goto(`/${locale}${target.path}`);
        await expect(page).toHaveURL(new RegExp(`${target.path}$`));
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.waitForLoadState('networkidle');
        await page.addStyleTag({
          content: `html { font-size: ${mode.textScale}; }`,
        });
        await expect(page.locator('html')).toHaveCSS('font-size', mode.fontPx);
        if (target.name === 'snapshot') {
          await page
            .getByRole('region', {
              name: catalogs[locale as Locale].CalculationPage.roomsTitle,
              exact: true,
            })
            .scrollIntoViewIfNeeded();
          await expect
            .poll(async () => (await overflowOf(page)).clipped)
            .toEqual([]);
        }

        const { scrollWidth, clientWidth, offenders, clipped } =
          await overflowOf(page);
        expect(
          scrollWidth,
          `overflowing elements: ${offenders.join('; ')}`,
        ).toBeLessThanOrEqual(clientWidth);
        expect(clipped, 'content clipped by overflow').toEqual([]);
      });
    }
  }
}

for (const theme of themes) {
  for (const mode of modes) {
    test(`interior with cut and note in ${theme} theme has no horizontal overflow at ${mode.name}`, async ({
      page,
    }) => {
      test.skip(isLive(), 'relies on mocked pricing data');
      await page.setViewportSize(NARROW);
      await openInteriorWithCut(
        page,
        theme,
        test.info().project.name as Locale,
      );
      await page.addStyleTag({
        content: `html { font-size: ${mode.textScale}; }`,
      });
      await expect(page.locator('html')).toHaveCSS('font-size', mode.fontPx);

      const { scrollWidth, clientWidth, offenders, clipped } =
        await overflowOf(page);
      expect(
        scrollWidth,
        `overflowing elements: ${offenders.join('; ')}`,
      ).toBeLessThanOrEqual(clientWidth);
      expect(clipped, 'content clipped by overflow').toEqual([]);
    });
  }
}

for (const theme of themes) {
  for (const mode of modes) {
    test(`openings editor in ${theme} theme fits and has no axe violations at ${mode.name}`, async ({
      page,
    }) => {
      test.skip(isLive(), 'relies on the mocked catalog');
      const locale = test.info().project.name as Locale;
      const messages = catalogs[locale];
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await installMockApi(page.context());
      await seed(page, theme, makeInteriorDraft());
      await page.setViewportSize(NARROW);
      await page.goto(`/${locale}/configurator/interior`);
      await page
        .getByRole('button', { name: messages.ChosenList.openPicker })
        .click();
      await page.getByRole('tab', { name: messages.RoomElements.tab }).click();
      await page
        .getByRole('button', { name: messages.RoomElements.arrange })
        .click();
      await page.addStyleTag({
        content: `html { font-size: ${mode.textScale}; }`,
      });
      await expect(page.locator('html')).toHaveCSS('font-size', mode.fontPx);

      const dialog = page.getByRole('dialog', {
        name: messages.OpeningsEditor.title,
      });
      await dialog.locator('[data-opening-id]').first().press('Enter');
      await expect(dialog.getByRole('textbox').first()).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: messages.OpeningsEditor.close }),
      ).toBeInViewport({ ratio: 1 });
      const outside = await dialog.evaluate((root) =>
        [root, ...root.querySelectorAll('*')]
          .filter((element) => {
            const { left, right } = element.getBoundingClientRect();
            return left < -0.5 || right > innerWidth + 0.5;
          })
          .map((element) => element.outerHTML.slice(0, 80)),
      );
      expect(outside).toEqual([]);

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target.join(' ')),
        })),
      ).toEqual([]);
    });
  }
}

test.describe('construction cut accessibility', () => {
  for (const theme of themes) {
    test(`interior with cut and note in ${theme} theme has no axe violations`, async ({
      page,
    }) => {
      test.skip(isLive(), 'relies on mocked pricing data');
      await openInteriorWithCut(
        page,
        theme,
        test.info().project.name as Locale,
      );

      await expect(page).toHaveTitle(/.+/);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target.join(' ')),
        })),
      ).toEqual([]);
    });
  }
});

const adminPages = [
  { name: 'admin home', path: '/admin' },
  { name: 'products list', path: '/admin/catalog/products' },
  {
    name: 'product form',
    path: `/admin/catalog/products/${adminIds.products.laminate}`,
  },
  {
    name: 'pricing rule form',
    path: `/admin/pricing/rules/${adminIds.rules.categoryLaminate}`,
  },
  { name: 'lead page', path: `/admin/leads/${adminIds.leads.new}` },
] as const;

test.describe('admin accessibility', () => {
  test.use({ viewport: { width: 900, height: 1600 } });

  for (const theme of themes) {
    for (const target of adminPages) {
      test(`${target.name} in ${theme} theme has no axe violations`, async ({
        page,
      }) => {
        test.skip(isLive(), 'relies on the mocked admin api');
        const locale = test.info().project.name;
        await installMockApi(page.context());
        await loginAs(page, 'admin');
        await page.addInitScript(
          ([themeKey, mode]) => {
            window.localStorage.setItem(themeKey, mode);
          },
          [THEME_STORAGE_KEY, theme] as const,
        );

        await page.goto(`/${locale}${target.path}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.waitForLoadState('networkidle');

        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(
          violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target.join(' ')),
          })),
        ).toEqual([]);
      });
    }
  }
});
