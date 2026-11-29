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

const field = (page: Page, label: string) =>
  page.getByRole('textbox', { name: label, exact: true });

const saveButton = (page: Page) =>
  page.getByRole('button', { name: messages().Admin.form.save, exact: true });

const toast = (page: Page, text: string) =>
  page
    .getByRole('region', { name: messages().Admin.toasts.label })
    .getByRole('status')
    .filter({ hasText: text });

async function openRule(page: Page, id: string) {
  await page.goto(`/${locale()}/admin/pricing/rules/${id}`);
  await expect(field(page, messages().AdminFormula.editor.cost)).toBeVisible();
}

test.describe('formula editor', () => {
  test('shows the error position and disables saving', async ({ page }) => {
    const { editor } = messages().AdminFormula;
    await openRule(page, adminIds.rules.categoryLaminate);
    const cost = field(page, editor.cost);
    const quantity = field(page, editor.quantity);

    await cost.fill('quantity * (');
    await expect(cost).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('mark[data-error]').first()).toBeAttached();
    await expect(
      page.getByRole('button', { name: editor.goToError }),
    ).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();

    await cost.fill('quantity * price');
    await expect(cost).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('mark[data-error]')).toHaveCount(0);

    await quantity.fill('floorArea * (1 + waste');
    await expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await expect(saveButton(page)).toBeDisabled();
  });

  test('inserts a coefficient at the caret', async ({ page }) => {
    const { editor } = messages().AdminFormula;
    await openRule(page, adminIds.rules.categoryLaminate);
    const quantity = field(page, editor.quantity);

    await quantity.fill('floorArea + 1');
    await quantity.press('Home');
    for (let step = 0; step < 'floorArea'.length; step += 1) {
      await quantity.press('ArrowRight');
    }
    await page
      .getByRole('button', { name: editor.groupCoefficients, exact: true })
      .click();
    await page.getByRole('button', { name: /coef\.labor_per_sqm$/ }).click();

    await expect(quantity).toHaveValue('floorArea coef.labor_per_sqm + 1');
    await expect(quantity).toBeFocused();
    expect(
      await quantity.evaluate(
        (input: HTMLTextAreaElement) => input.selectionStart,
      ),
    ).toBe('floorArea coef.labor_per_sqm'.length);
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
