import { expect, type Locator, type Page, test } from '@playwright/test';
import { makeInteriorDraft, makePricingData } from '@/test/fixtures';
import { seedDraft } from './draft';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const LAMINATE_NAME = 'Oak Natural Laminate';
const TILE_NAME = 'Stone Grey Porcelain Tile';
const cableName = { en: 'Heating cable', uk: 'Гріючий кабель' };
const ruleText = {
  en: {
    title: 'Covering is not for heated floors',
    text: 'This covering is not rated for heating and may warp above the cable.',
    suggestion: 'Choose a covering suitable for heated floors.',
    bad: 'Not for heated floor',
    ok: 'Heated floor ready',
  },
  uk: {
    title: 'Покриття не для теплої підлоги',
    text: 'Це покриття не розраховане на нагрів і може деформуватися над кабелем.',
    suggestion: 'Оберіть покриття, придатне для теплої підлоги.',
    bad: 'Не над кабелем',
    ok: 'Можна над кабелем',
  },
};

function makePricingWithHeatedLivingRoom() {
  const data = makePricingData();
  return {
    ...data,
    options: data.options.map((option) =>
      option.code === 'HEATED_FLOOR'
        ? { ...option, roomTypeCodes: [...option.roomTypeCodes, 'LIVING_ROOM'] }
        : option,
    ),
  };
}

async function setup(page: Page, heatedFloor: boolean) {
  await installMockApi(page.context());
  await page.route('**/api/v1/public/pricing-data', (route) =>
    route.fulfill({ json: makePricingWithHeatedLivingRoom() }),
  );
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(page, {
    ...draft,
    rooms: [{ ...first, heatedFloor }, ...rest],
  });
}

const cutOf = (page: Page, locale: Locale) =>
  page.getByRole('region', { name: catalogs[locale].Cut.title });

const remarksOf = (page: Page, locale: Locale) =>
  page.getByRole('list', { name: catalogs[locale].CutRemarks.label });

function toNumber(text: string) {
  const match = text.match(/\d[\d\s  .,]*/);
  if (!match) {
    throw new Error(`No amount in "${text}"`);
  }
  const raw = match[0].trim().replace(/[\s  ]/g, '');
  const decimal = raw.match(/[.,](\d{1,2})$/);
  if (!decimal) {
    return Number(raw.replace(/[.,]/g, ''));
  }
  const integer = raw.slice(0, raw.length - decimal[0].length);
  return Number(`${integer.replace(/[.,]/g, '')}.${decimal[1]}`);
}

async function totalOf(page: Page, locale: Locale) {
  const label = page
    .getByText(catalogs[locale].Configurator.totalLabel, { exact: true })
    .filter({ visible: true })
    .first();
  return toNumber(
    await label.locator('xpath=following-sibling::b').innerText(),
  );
}

async function openPicker(page: Page, locale: Locale) {
  await page
    .getByRole('button', { name: catalogs[locale].ChosenList.openPicker })
    .first()
    .click();
  return page.getByRole('dialog');
}

function cardOf(dialog: Locator, productName: string) {
  return dialog.getByRole('listitem').filter({ hasText: productName }).first();
}

test.describe('cut remarks with a heated floor', () => {
  test.skip(isLive(), 'relies on mocked pricing data');

  test('adds the cable to the cut and notes it above', async ({ page }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page, true);
    await page.goto(`/${locale}/configurator/interior`);

    const cut = cutOf(page, locale);
    const note = page.getByText(messages.HeatedFloorNote.text);
    await expect(note).toBeVisible();
    await expect(
      cut.locator('li[data-kind="new"]').filter({ hasText: cableName[locale] }),
    ).toHaveCount(1);
    const noteBox = await note.boundingBox();
    const cutBox = await cut.boundingBox();
    expect(noteBox?.y ?? Infinity).toBeLessThan(cutBox?.y ?? 0);
  });

  test('marks the incompatible covering with a numbered remark', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    const texts = ruleText[locale];
    await setup(page, true);
    await page.goto(`/${locale}/configurator/interior`);

    const remark = remarksOf(page, locale).getByTestId('cut-remark');
    await expect(remark).toHaveCount(1);
    await expect(remark).toContainText(texts.title);
    await expect(remark).toContainText(texts.text);
    await expect(remark).toContainText(texts.suggestion);

    const marked = cutOf(page, locale).locator('li[aria-describedby]');
    await expect(marked).toHaveCount(1);
    await expect(marked).toContainText('1');
    const describedBy = await marked.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    await expect(page.locator(`[id="${describedBy}"]`)).toContainText(
      texts.title,
    );
  });

  test('tags product cards by compatibility', async ({ page }) => {
    const locale = test.info().project.name as Locale;
    const texts = ruleText[locale];
    await setup(page, true);
    await page.goto(`/${locale}/configurator/interior`);

    const dialog = await openPicker(page, locale);
    await expect(cardOf(dialog, LAMINATE_NAME)).toContainText(texts.bad);
    await expect(cardOf(dialog, TILE_NAME)).toContainText(texts.ok);
  });

  test('replaces the covering by the exact delta and clears the remark', async ({
    page,
  }) => {
    const locale = test.info().project.name as Locale;
    await setup(page, true);
    await page.goto(`/${locale}/configurator/interior`);

    const replace = remarksOf(page, locale).getByRole('button', {
      name: new RegExp(`${TILE_NAME}\\s+[+\\-−–]`),
    });
    await expect(replace).toBeVisible();
    const delta = toNumber(await replace.innerText());
    const sign = (await replace.innerText()).match(
      /[+\-−–]\s*[^\d\s]*\s*\d/,
    )?.[0];
    const direction = sign?.startsWith('+') ? 1 : -1;
    const before = await totalOf(page, locale);

    await replace.click();

    await expect(remarksOf(page, locale)).toHaveCount(0);
    await expect
      .poll(async () => Math.round((await totalOf(page, locale)) * 100))
      .toBe(Math.round((before + direction * delta) * 100));
  });

  test('lists the risk in the estimate', async ({ page }) => {
    const locale = test.info().project.name as Locale;
    const messages = catalogs[locale];
    await setup(page, true);
    await page.goto(`/${locale}/configurator/interior`);
    await expect(remarksOf(page, locale)).toBeVisible();

    await page
      .getByRole('button', { name: messages.Configurator.next })
      .first()
      .click();
    await expect(page).toHaveURL(/\/configurator\/result$/);

    const risks = page.getByRole('list', {
      name: messages.EstimateBreakdown.risksLabel,
    });
    await expect(risks).toContainText(messages.EstimateBreakdown.risk);
    await expect(risks).toContainText(ruleText[locale].title);
  });
});
