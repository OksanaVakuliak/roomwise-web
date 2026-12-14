import { expect, type Locator, type Page, test } from '@playwright/test';
import { makeInteriorDraft, makePricingData } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const NARROW = { width: 320, height: 640 };
const TILE_NAME = 'Stone Grey Porcelain Tile';
const LAMINATE_LAYERS_TOTAL = 420;
const TILE_LAYERS_TOTAL = 715;

const adhesiveName = { en: 'Tile adhesive', uk: 'Клей для плитки' };
const underlayName = { en: 'Underlay', uk: 'Підкладка' };

function makePricingWithTileTemplate() {
  const data = makePricingData();
  const floor = data.layerTemplates?.find((item) => item.id === 'lt-floor');
  if (!floor) {
    throw new Error('Pricing fixture lacks the floor layer template');
  }
  return {
    ...data,
    layerTemplates: [
      ...(data.layerTemplates ?? []),
      {
        ...floor,
        id: 'lt-floor-tile',
        categoryId: null,
        materialTypeId: 'mt-tile',
        layers: floor.layers.map((layer) => {
          if (layer.key === 'underlay') {
            return {
              ...layer,
              key: 'adhesive',
              name: adhesiveName,
              hatch: 'glue' as const,
              thicknessMm: 5,
              binding: {
                kind: 'ACCESSORY' as const,
                coefficientKey: 'tile_glue',
              },
            };
          }
          return layer.key === 'finish'
            ? { ...layer, hatch: 'tile' as const }
            : layer;
        }),
      },
    ],
  };
}

async function setup(page: Page) {
  await installMockApi(page.context());
  await page.route('**/api/v1/public/pricing-data', (route) =>
    route.fulfill({ json: makePricingWithTileTemplate() }),
  );
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(page, {
    ...draft,
    rooms: [{ ...first, heatedFloor: false }, ...rest],
  });
}

const cutOf = (page: Page, locale: Locale) =>
  page.getByRole('region', { name: catalogs[locale].Cut.title });

const newLayers = (cut: Locator) => cut.locator('li[data-kind="new"]');

function toNumber(text: string) {
  const match = text.match(/\d[\d\s  .,]*/);
  if (!match) {
    throw new Error(`No amount in "${text}"`);
  }
  const raw = match[0].trim().replace(/[\s  ]/g, '');
  const decimal = raw.match(/[.,](\d{1,2})$/);
  if (!decimal) {
    return Number(raw.replace(/[.,]/g, ''));
  }
  const integer = raw.slice(0, raw.length - decimal[0].length);
  return Number(`${integer.replace(/[.,]/g, '')}.${decimal[1]}`);
}

async function layerTotal(cut: Locator) {
  const texts = await newLayers(cut).allInnerTexts();
  return texts
    .map((text) => toNumber(text.trim().split('\n').at(-1) ?? ''))
    .reduce((sum, value) => sum + value, 0);
}

async function pickFloor(page: Page, locale: Locale, productName: string) {
  await page
    .getByRole('button', { name: catalogs[locale].ChosenList.openPicker })
    .first()
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(productName) })
    .first()
    .click();
}

async function overflowOf(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const limit = root.clientWidth;
    const offenders = [...document.body.querySelectorAll('*')]
      .filter((element) => {
        for (
          let parent = element.parentElement;
          parent && parent !== document.body;
          parent = parent.parentElement
        ) {
          if (getComputedStyle(parent).overflowX !== 'visible') return false;
        }
        return Math.round(element.getBoundingClientRect().right) > limit;
      })
      .slice(0, 5)
      .map(
        (element) =>
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)}`,
      );
    return { scrollWidth: root.scrollWidth, clientWidth: limit, offenders };
  });
}

test.describe('floor construction cut', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  test('follows the chosen floor and adds up to the estimate line', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page);
    await page.goto(`/${locale}/configurator/interior`);

    const cut = cutOf(page, locale);
    const underlay = newLayers(cut).filter({ hasText: underlayName[locale] });
    const adhesive = newLayers(cut).filter({ hasText: adhesiveName[locale] });
    await expect(
      cut.getByRole('heading', { level: 3, name: messages.Cut.title }),
    ).toBeVisible();
    await expect(underlay).toHaveCount(1);
    await expect(adhesive).toHaveCount(0);
    expect(await layerTotal(cut)).toBe(LAMINATE_LAYERS_TOTAL);

    await page.evaluate(() => {
      Object.assign(window, { reloadMarker: true });
    });
    await pickFloor(page, locale, TILE_NAME);

    await expect(adhesive).toHaveCount(1);
    await expect(underlay).toHaveCount(0);
    expect(
      await page.evaluate(() => 'reloadMarker' in window),
      'the page was reloaded',
    ).toBe(true);
    expect(await layerTotal(cut)).toBe(TILE_LAYERS_TOTAL);

    await page
      .getByRole('button', { name: messages.Configurator.next })
      .first()
      .click();
    await expect(page).toHaveURL(/\/configurator\/result$/);
    await expect(page.getByText(TILE_NAME).first()).toBeVisible();
    const text = await page.locator('main').innerText();
    const floorLine = text.match(
      new RegExp(`\\n2\\.1\\n${TILE_NAME}\\n[^\\n]+\\n([^\\n]+)\\n`),
    );
    expect(floorLine, 'floor line of the first room').not.toBeNull();
    expect(toNumber(floorLine?.[1] ?? '')).toBe(TILE_LAYERS_TOTAL);
  });

  for (const scale of [
    { name: '320px', textScale: '100%', fontPx: '16px' },
    { name: '320px at 200% text', textScale: '200%', fontPx: '32px' },
  ]) {
    test(`has no horizontal overflow at ${scale.name}`, async ({ page }) => {
      const locale = test.info().project.name as Locale;
      await setup(page);
      await page.setViewportSize(NARROW);
      await page.goto(`/${locale}/configurator/interior`);
      const cut = cutOf(page, locale);
      await expect(cut.getByRole('heading', { level: 3 })).toBeVisible();
      await expect(newLayers(cut).first()).toBeVisible();
      await page.addStyleTag({
        content: `html { font-size: ${scale.textScale}; }`,
      });
      await expect(page.locator('html')).toHaveCSS('font-size', scale.fontPx);
      const { scrollWidth, clientWidth, offenders } = await overflowOf(page);
      expect(
        scrollWidth,
        `overflowing elements: ${offenders.join('; ')}`,
      ).toBeLessThanOrEqual(clientWidth);
    });
  }
});
