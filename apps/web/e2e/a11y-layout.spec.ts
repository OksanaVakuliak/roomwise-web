import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { ROOM_NAME_MAX } from '@/lib/draft/schema';
import { THEME_STORAGE_KEY } from '@/lib/theme/constants';
import {
  adminIds,
  calculationIds,
  makeDraftRoom,
  makeFullRoomsDraft,
  makePricingData,
  makeVersionView,
} from '@/test/fixtures';
import { seedDraft } from './draft';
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
  draft: ReturnType<typeof extremeDraft>,
) {
  await page.addInitScript(
    ([themeKey, mode]) => {
      window.localStorage.setItem(themeKey, mode);
    },
    [THEME_STORAGE_KEY, theme] as const,
  );
  await seedDraft(page, draft);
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
        store.calculations.set(calculationIds.publicId, makeVersionView());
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
