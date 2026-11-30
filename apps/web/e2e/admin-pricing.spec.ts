import { expect, type Page, test } from '@playwright/test';
import { adminIds } from '@/test/fixtures';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive, loginAs } from './mock-api';

const locale = () => test.info().project.name as Locale;
const messages = () => catalogs[locale()];

test.use({ viewport: { width: 900, height: 1600 } });

test.beforeEach(async ({ page }) => {
  test.skip(isLive(), 'relies on the mocked admin api');
  await installMockApi(page.context());
  await loginAs(page, 'admin');
});

const saveButton = (page: Page) =>
  page.getByRole('button', { name: messages().Admin.form.save, exact: true });

const toast = (page: Page, text: string) =>
  page
    .getByRole('region', { name: messages().Admin.toasts.label })
    .getByRole('status')
    .filter({ hasText: text });

async function openRule(page: Page, id: string) {
  await page.goto(`/${locale()}/admin/pricing/rules/${id}`);
  await expect(
    page.getByLabel(messages().AdminRules.builder.material.measure, {
      exact: true,
    }),
  ).toBeVisible();
}

test.describe('rule builder', () => {
  test('opens a template rule with its values and no formula fields', async ({
    page,
  }) => {
    const { material } = messages().AdminRules.builder;
    await openRule(page, adminIds.rules.categoryLaminate);

    await expect(
      page.getByLabel(material.measure, { exact: true }),
    ).toHaveValue('floorArea');
    await expect(
      page.getByRole('checkbox', { name: material.waste, exact: true }),
    ).toBeChecked();
    await expect(
      page.getByRole('checkbox', { name: material.laborEnabled, exact: true }),
    ).toBeChecked();
    await expect(
      page.getByLabel(material.laborRate, { exact: true }),
    ).toHaveValue('labor_per_sqm');
    await expect(page.getByRole('textbox', { name: /formula/i })).toHaveCount(
      0,
    );
    await expect(saveButton(page)).toBeDisabled();
  });

  test('blocks saving until a surcharge has a coefficient, then saves', async ({
    page,
  }) => {
    const { material } = messages().AdminRules.builder;
    const { problems } = messages().AdminRules.builder;
    await openRule(page, adminIds.rules.categoryLaminate);

    await page
      .getByRole('button', { name: material.addAddon, exact: true })
      .click();
    await expect(page.getByText(problems.EMPTY_KEY)).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();

    await page
      .getByLabel(material.addonCoefficient, { exact: true })
      .selectOption('heated_floor_per_sqm');
    await expect(page.getByText(problems.EMPTY_KEY)).toHaveCount(0);
    await expect(saveButton(page)).toBeEnabled();

    await saveButton(page).click();
    await expect(toast(page, messages().Admin.form.savedCost)).toBeVisible();
  });

  test('previews the result for the default sample', async ({ page }) => {
    const { preview } = messages().AdminFormula;
    await openRule(page, adminIds.rules.categoryLaminate);

    await expect(page.getByLabel(preview.length, { exact: true })).toHaveValue(
      '4',
    );
    await expect(page.getByLabel(preview.width, { exact: true })).toHaveValue(
      '3.5',
    );
    await expect(page.getByLabel(preview.height, { exact: true })).toHaveValue(
      '2.7',
    );

    const result = page
      .getByRole('region', { name: preview.title, exact: true })
      .locator('dl')
      .filter({ has: page.getByText(preview.amount, { exact: true }) });
    const number = new Intl.NumberFormat(locale(), {
      maximumFractionDigits: 3,
    });
    await expect(result).toContainText(number.format(15.4));
    await expect(result).toContainText(preview.amount);
    await expect(result).toContainText(preview.labor);
    await expect(page.getByText(preview.incomplete)).toHaveCount(0);
  });

  test('shows a rule outside the templates read-only', async ({ page }) => {
    const { readOnly, composite } = messages().AdminRules.builder;
    await page.goto(
      `/${locale()}/admin/pricing/rules/${adminIds.rules.surfaceCeiling}`,
    );

    await expect(page.getByText(readOnly.title)).toBeVisible();
    await expect(page.getByText(readOnly.text)).toBeVisible();
    await expect(
      page.getByRole('button', { name: composite.addTerm, exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', {
        name: messages().Admin.form.delete,
        exact: true,
      }),
    ).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();
  });
});

test('lists the dependencies of a coefficient that cannot be deleted', async ({
  page,
}) => {
  const { inUse } = messages().AdminCoefficients;
  const names = {
    en: ['Wall preparation', 'Base works'],
    uk: ['Підготовка стін', 'Базові роботи'],
  }[locale()];
  await page.goto(
    `/${locale()}/admin/pricing/coefficients/${adminIds.coefficients.puttyLayers}`,
  );

  await page
    .getByRole('button', { name: messages().Admin.form.delete, exact: true })
    .click();

  const blocked = page.getByRole('dialog', { name: inUse.title });
  await expect(blocked).toBeVisible();
  await expect(blocked).toContainText(inUse.intro);
  for (const name of names) {
    await expect(
      blocked.getByRole('listitem').filter({
        hasText: inUse.rule.replace('{name}', name),
      }),
    ).toBeVisible();
  }

  await blocked
    .getByRole('button', { name: inUse.understood, exact: true })
    .click();
  await expect(blocked).toBeHidden();
  await expect(page).toHaveURL(
    /\/admin\/pricing\/coefficients\/[0-9a-f-]{36}$/,
  );
});

test('sets and cancels a manual exchange rate', async ({ page }) => {
  const { exchangeRate } = messages().AdminPricing;
  const rate = (value: number) =>
    new Intl.NumberFormat(locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(value);
  await page.goto(`/${locale()}/admin/pricing/exchange-rate`);

  const active = page
    .locator('dt', { hasText: exchangeRate.active })
    .locator('xpath=following-sibling::dd[1]');
  await expect(active).toContainText(rate(41.5));
  await expect(active).toContainText(exchangeRate.source.NBU);
  await expect(
    page.getByRole('button', { name: exchangeRate.cancel.button }),
  ).toHaveCount(0);

  await page.getByLabel(exchangeRate.form.label).first().fill('43.25');
  await page
    .getByRole('button', { name: exchangeRate.form.submit, exact: true })
    .click();
  await expect(toast(page, exchangeRate.form.saved)).toBeVisible();
  await expect(active).toContainText(rate(43.25));
  await expect(active).toContainText(exchangeRate.source.MANUAL);

  await page
    .getByRole('button', { name: exchangeRate.cancel.button, exact: true })
    .click();
  await page
    .getByRole('dialog', { name: exchangeRate.cancel.title })
    .getByRole('button', { name: exchangeRate.cancel.confirm, exact: true })
    .click();
  await expect(toast(page, exchangeRate.cancel.done)).toBeVisible();
  await expect(active).toContainText(rate(41.5));
  await expect(active).toContainText(exchangeRate.source.NBU);
  await expect(
    page.getByRole('button', { name: exchangeRate.cancel.button }),
  ).toHaveCount(0);
});
