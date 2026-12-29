import { expect, type Page, test } from '@playwright/test';
import { DRAFT_STORAGE_KEY } from '@/stores/draft';
import {
  catalogs,
  escapeRegExp,
  fillField,
  type Locale,
  press,
  tabTo,
  templateToRegExp,
} from './keyboard';
import { installMockApi } from './mock-api';

const DOOR = 'default:DOOR_INTERIOR:1';

const storedElements = (page: Page) =>
  page.evaluate((key) => {
    const { state } = JSON.parse(localStorage.getItem(key) ?? '{}');
    return state?.rooms[0]?.elements;
  }, DRAFT_STORAGE_KEY);

test('keyboard-only main flow', async ({ page, browser }) => {
  const locale = test.info().project.name as Locale;
  const messages = catalogs[locale];
  const object = messages.ObjectStep;
  const store = await installMockApi(page.context());

  await page.goto(`/${locale}/configurator/object`);
  await tabTo(page, page.getByRole('radio', { name: object.form.finishRough }));
  await page.keyboard.press('ArrowDown');
  await expect(
    page.getByRole('radio', { name: object.form.finishPre }),
  ).toBeChecked();
  await fillField(page, object.form.totalArea, '60');
  await press(page, object.rooms.add);
  await expect(
    page.getByRole('combobox', { name: object.rooms.type }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    page.getByRole('combobox', { name: object.rooms.type }),
  ).not.toHaveValue('');
  await fillField(page, object.rooms.length, '5');
  await fillField(page, object.rooms.width, '4');
  await fillField(page, object.rooms.height, '2.7');
  await press(page, messages.Configurator.next);
  await expect(page).toHaveURL(/\/configurator\/engineering$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(
    page.getByRole('status', { name: messages.ZoneStates.loading.engineering }),
  ).toBeHidden();
  const apartmentSwitches = page
    .getByRole('region', { name: messages.EngineeringStep.apartmentTitle })
    .getByRole('switch');
  if ((await apartmentSwitches.count()) > 0) {
    const checkedSwitches = apartmentSwitches.and(
      page.getByRole('switch', { checked: true }),
    );
    const checkedBefore = await checkedSwitches.count();
    await tabTo(
      page,
      apartmentSwitches
        .and(page.getByRole('switch', { checked: false }))
        .first(),
    );
    await page.keyboard.press('Space');
    await expect(checkedSwitches).toHaveCount(checkedBefore + 1);
  }
  await press(page, messages.Configurator.next);
  await expect(page).toHaveURL(/\/configurator\/style$/);
  await press(page, templateToRegExp(messages.StyleStep.chooseLabel));
  await press(page, messages.Configurator.next);
  await expect(page).toHaveURL(/\/configurator\/interior$/);
  await expect(
    page.getByRole('region', { name: messages.Cut.title }),
  ).toBeVisible();
  const chosenRows = page
    .getByRole('region')
    .filter({ hasNot: page.getByRole('heading', { name: messages.Cut.title }) })
    .getByRole('list');
  const firstCategory = chosenRows.first().getByRole('button').first();
  await tabTo(page, firstCategory);
  await page.keyboard.press('Enter');
  const pattern = templateToRegExp(messages.ProductShowcase.chooseLabel);
  const candidate = page
    .getByRole('dialog')
    .getByRole('button', { name: pattern, pressed: false })
    .first();
  await expect(candidate).toBeVisible();
  const label = (await candidate.getAttribute('aria-label')) as string;
  const productName = (label.match(pattern) as RegExpMatchArray)[1];
  await tabTo(page, candidate);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(
    chosenRows
      .first()
      .getByRole('button', { name: new RegExp(escapeRegExp(productName)) }),
  ).toBeVisible();

  await press(page, messages.ChosenList.openPicker);
  const elementsTab = page.getByRole('tab', {
    name: messages.RoomElements.tab,
  });
  await tabTo(page, page.getByRole('tab', { selected: true }).first());
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    await expect(elementsTab).toBeFocused({ timeout: 200 });
  }).toPass();
  await page.keyboard.press('Enter');
  await press(page, messages.RoomElements.arrange);
  const editor = page.getByRole('dialog', {
    name: messages.OpeningsEditor.title,
  });
  const door = editor.locator(`[data-opening-id="${DOOR}"]`);
  await expect(door).toHaveAttribute('data-wall', 'A');
  await tabTo(page, door);
  await page.keyboard.press('ArrowUp');
  const movedDoor = expect.objectContaining({
    clientId: DOOR,
    placement: { wall: 'A', offsetMm: 150, bottomMm: 0 },
  });
  await expect
    .poll(() => storedElements(page))
    .toEqual(expect.arrayContaining([movedDoor]));
  const arranged = await storedElements(page);
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await press(page, messages.Configurator.next);
  await expect(page).toHaveURL(/\/configurator\/result$/);
  const saving = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      new URL(request.url()).pathname.endsWith('/public/calculations'),
  );
  await press(page, messages.SaveCalculation.save);
  const { configuration } = (await saving).postDataJSON();
  expect(configuration.rooms[0].elements).toEqual(arranged);
  const snapshotLink = page.getByRole('link', {
    name: messages.SavedLink.open,
  });
  await expect(snapshotLink).toBeVisible();
  const snapshotPath = await snapshotLink.getAttribute('href');
  expect(snapshotPath).toContain(`/${locale}/calculations/`);

  const fresh = await browser.newContext({
    locale,
    viewport: page.viewportSize() ?? undefined,
  });
  await installMockApi(fresh, store);
  const snapshotPage = await fresh.newPage();
  await snapshotPage.goto(snapshotPath as string);
  await expect(
    snapshotPage.getByRole('heading', {
      level: 1,
      name: messages.CalculationPage.heading,
    }),
  ).toBeVisible();
  await expect(
    snapshotPage.getByRole('heading', {
      level: 2,
      name: new RegExp(messages.CalculationPage.totalLabel),
    }),
  ).toBeVisible();
  await expect(snapshotPage.getByText(productName).first()).toBeVisible();
  const [cutBefore, cutAfter] = messages.CalculationPage.cutTitle
    .split('{room}')
    .map(escapeRegExp);
  await expect(
    snapshotPage
      .getByRole('heading', { name: new RegExp(`^${cutBefore}.+${cutAfter}$`) })
      .first(),
  ).toBeVisible();
  await fresh.close();

  const lead = messages.Lead;
  await press(page, lead.open);
  await fillField(page, lead.form.name, 'E2E Roomwise');
  await fillField(page, lead.form.phone, '+380501234567');
  await tabTo(page, page.getByRole('checkbox', { name: lead.form.consent }));
  await page.keyboard.press('Space');
  await press(page, lead.form.submit);
  const [before, after] = lead.confirmation.title
    .split('{number}')
    .map(escapeRegExp);
  await expect(
    page.getByText(new RegExp(`^${before}\\d+${after}$`)),
  ).toBeVisible();
});
