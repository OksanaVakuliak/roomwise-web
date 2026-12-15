import { expect, type Locator, type Page, test } from '@playwright/test';
import { makePartialDraft } from '@/test/fixtures';
import { seedDraft } from './draft';
import {
  EMBED_UNIT_PRICE,
  insertNames,
  makeEngineeringWithUtilities,
  makePricingWithUtilities,
  utilityNames,
} from './fixtures/utilities';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const EMBEDS_QUANTITY = 3;
const WIRING_NAME = 'Replace wiring in the room';

async function setup(page: Page, locale: Locale) {
  await installMockApi(page.context());
  await page.route('**/api/v1/public/pricing-data', (route) =>
    route.fulfill({ json: makePricingWithUtilities() }),
  );
  await page.route('**/api/v1/public/engineering*', (route) =>
    route.fulfill({ json: makeEngineeringWithUtilities(locale) }),
  );
  const draft = makePartialDraft({
    step: 'engineering',
    furthestStep: 'engineering',
  });
  await seedDraft(page, { ...draft, rooms: [draft.rooms[0]] });
  await page.setViewportSize({ width: 1280, height: 900 });
}

const amountOf = (text: string) => {
  const match = text.match(/[$₴]?\s?\d(?:[\d\s\u00a0\u202f.,]*\d)?\s?[$₴]?/);
  if (!match) {
    throw new Error(`No amount in "${text}"`);
  }
  return match[0].trim();
};

const digitsOf = (amount: string) => amount.replace(/\D/g, '');

const lastLine = (text: string) => text.trim().split('\n').at(-1) ?? '';

async function optionCost(row: Locator) {
  const text = await row.innerText();
  return amountOf(lastLine(text.replace(/·/g, '\n')));
}

const insertOf = (cut: Locator, name: string) =>
  cut.locator('li[data-role="insert"]').filter({ hasText: name });

test.describe('utility inserts in wall and ceiling cuts', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  test('show the chosen engineering at the price of its estimate line', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page, locale);
    await page.goto(`/${locale}/configurator/engineering`);

    const toggle = (name: string) => page.getByRole('switch', { name });
    const rowOf = (name: string) =>
      toggle(name).locator('xpath=ancestor::div[1]');

    await toggle(WIRING_NAME).click();
    await toggle(utilityNames.ventilation[locale]).click();
    await toggle(utilityNames.embeds[locale]).click();
    const embedsName = utilityNames.embeds[locale];
    const increment = page.getByRole('button', {
      name: messages.OptionList.increment.replace('{name}', embedsName),
    });
    for (let step = 1; step < EMBEDS_QUANTITY; step += 1) {
      await increment.click();
    }
    await expect(
      page.getByRole('spinbutton', {
        name: messages.OptionList.quantityOf.replace('{name}', embedsName),
      }),
    ).toHaveValue(String(EMBEDS_QUANTITY));

    const wiringCost = await optionCost(rowOf(WIRING_NAME));
    const ventilationCost = await optionCost(
      rowOf(utilityNames.ventilation[locale]),
    );
    const embedsCost = await optionCost(rowOf(embedsName));
    expect(digitsOf(embedsCost)).toBe(
      String(EMBEDS_QUANTITY * EMBED_UNIT_PRICE),
    );

    const next = page.getByRole('button', { name: messages.Configurator.next });
    await next.first().click();
    await expect(page).toHaveURL(/\/configurator\/style$/);
    await next.first().click();
    await expect(page).toHaveURL(/\/configurator\/interior$/);

    await page.getByRole('tab', { name: messages.Surface.WALLS }).click();
    const walls = page.getByRole('region', { name: messages.Cut.titleWalls });
    const wiring = insertOf(walls, insertNames.wiring[locale]);
    await expect(wiring).toHaveCount(1);
    await expect(wiring).toContainText(wiringCost);

    await page.getByRole('tab', { name: messages.Surface.CEILING }).click();
    const ceiling = page.getByRole('region', {
      name: messages.Cut.titleCeiling,
    });
    await expect(ceiling.locator('li[data-role="insert"]')).toHaveCount(2);
    await expect(insertOf(ceiling, insertNames.duct[locale])).toContainText(
      ventilationCost,
    );
    await expect(insertOf(ceiling, insertNames.embeds[locale])).toContainText(
      embedsCost,
    );

    await next.first().click();
    await expect(page).toHaveURL(/\/configurator\/result$/);

    const estimateLine = (name: string) =>
      page.getByRole('listitem').filter({ hasText: name }).last();
    await expect(estimateLine(WIRING_NAME)).toContainText(wiringCost);
    await expect(estimateLine(utilityNames.ventilation[locale])).toContainText(
      ventilationCost,
    );
    await expect(estimateLine(embedsName)).toContainText(embedsCost);
  });
});
