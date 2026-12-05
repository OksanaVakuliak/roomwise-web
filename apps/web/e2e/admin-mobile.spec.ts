import { expect, type Page, test } from '@playwright/test';
import { adminIds } from '@/test/fixtures';
import { saveButton, section, toast } from './admin-helpers';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive, loginAs } from './mock-api';

const locale = () => test.info().project.name as Locale;
const messages = () => catalogs[locale()];

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async () => {
  test.skip(isLive(), 'relies on the mocked admin api');
});

const panelPaths = [
  '/admin',
  '/admin/account',
  '/admin/settings',
  '/admin/leads',
  `/admin/leads/${adminIds.leads.new}`,
  '/admin/catalog/categories',
  '/admin/catalog/categories/new',
  `/admin/catalog/categories/${adminIds.categories.flooring}`,
  '/admin/catalog/material-types',
  '/admin/catalog/products',
  '/admin/catalog/products/new',
  `/admin/catalog/products/${adminIds.products.laminate}`,
  '/admin/catalog/room-types',
  '/admin/catalog/room-types/BEDROOM',
  '/admin/engineering/options',
  '/admin/engineering/package',
  '/admin/options',
  '/admin/pricing/coefficients',
  '/admin/pricing/coefficients/new',
  `/admin/pricing/coefficients/${adminIds.coefficients.laborRate}`,
  '/admin/pricing/exchange-rate',
  '/admin/pricing/rules',
  '/admin/pricing/rules/new',
  `/admin/pricing/rules/${adminIds.rules.categoryLaminate}`,
  '/admin/styles',
  '/admin/styles/new',
  `/admin/styles/${adminIds.styles.modern}`,
];

async function measureOverflow(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const offenders = [...document.body.querySelectorAll('*')]
      .map((element) => ({
        element,
        right: element.getBoundingClientRect().right,
      }))
      .filter(({ right }) => right > width)
      .sort((a, b) => b.right - a.right)
      .slice(0, 5)
      .map(({ element, right }) => {
        const classes =
          typeof element.className === 'string' && element.className
            ? `.${element.className.trim().split(/\s+/).join('.')}`
            : '';
        return `${element.tagName.toLowerCase()}${classes} (right ${Math.round(right)})`;
      });
    return {
      overflow: root.scrollWidth - width,
      offenders,
    };
  });
}

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SKELETON = '[class*="Skeleton"]';

async function openPage(page: Page, path: string, panel: boolean) {
  await page.goto(`/${locale()}${path}`);
  await expect(page).toHaveURL(
    new RegExp(`/${locale()}${escapeRegExp(path)}(\\?|$)`),
  );
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  if (panel) {
    await expect(
      page.getByRole('button', { name: messages().AdminNav.menu, exact: true }),
    ).toBeVisible();
  }
  await expect(page.locator(`main ${SKELETON}`)).toHaveCount(0);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
}

async function expectNoHorizontalScroll(page: Page, path: string) {
  const { overflow, offenders } = await measureOverflow(page);
  expect(
    overflow,
    `${path} overflows by ${overflow}px: ${offenders.join(' | ')}`,
  ).toBeLessThanOrEqual(0);
}

test.describe('admin pages have no horizontal scroll on a phone', () => {
  test('/admin/login', async ({ page }) => {
    await installMockApi(page.context());
    await openPage(page, '/admin/login', false);
    await expectNoHorizontalScroll(page, '/admin/login');
  });

  test('/admin/unknown-page', async ({ page }) => {
    await installMockApi(page.context());
    await loginAs(page, 'admin');
    await openPage(page, '/admin/unknown-page', false);
    await expectNoHorizontalScroll(page, '/admin/unknown-page');
  });

  for (const path of panelPaths) {
    test(path, async ({ page }) => {
      await installMockApi(page.context());
      await loginAs(page, 'admin');
      await openPage(page, path, true);
      await expectNoHorizontalScroll(page, path);
    });
  }

  test('with the navigation menu open', async ({ page }) => {
    await installMockApi(page.context());
    await loginAs(page, 'admin');
    await openPage(page, '/admin', true);
    await page
      .getByRole('button', { name: messages().AdminNav.menu, exact: true })
      .click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole('navigation', { name: messages().AdminNav.label }),
    ).toBeVisible();
    const { right, width } = await drawer.evaluate(async (element) => {
      await Promise.all(
        element
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished),
      );
      return {
        right: element.getBoundingClientRect().right,
        width: document.documentElement.clientWidth,
      };
    });
    expect(right).toBeLessThanOrEqual(width);
    await expectNoHorizontalScroll(page, 'menu');
  });
});

test.describe('admin actions on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await installMockApi(page.context());
    await loginAs(page, 'admin');
  });

  test('changes the status of a lead', async ({ page }) => {
    const { detail } = messages().AdminLeads;
    await page.goto(`/${locale()}/admin/leads/${adminIds.leads.new}`);
    await expect(page.getByLabel(detail.status.label)).toBeVisible();
    await page
      .getByLabel(detail.status.label)
      .selectOption({ value: 'IN_PROGRESS' });
    await page
      .getByRole('button', { name: detail.status.apply, exact: true })
      .click();
    const history = section(page, detail.sections.history).getByRole(
      'listitem',
    );
    await expect(history).toHaveCount(2);
    await expect(history.last()).toContainText(
      messages().Admin.status.IN_PROGRESS,
    );
  });

  test('changes the price of a product', async ({ page }) => {
    const { form } = messages().AdminCatalog.products;
    await page.goto(
      `/${locale()}/admin/catalog/products/${adminIds.products.laminate}`,
    );
    const price = page.getByLabel(form.price, { exact: true });
    await expect(price).toHaveValue(/^24[.,]50$/);
    await price.fill('27.80');
    await saveButton(page).click();
    await expect(toast(page, messages().Admin.form.saved)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(form.price, { exact: true })).toHaveValue(
      /^27[.,]80$/,
    );
  });

  test('changes the value of a coefficient', async ({ page }) => {
    const { form } = messages().AdminCoefficients;
    await page.goto(
      `/${locale()}/admin/pricing/coefficients/${adminIds.coefficients.laborRate}`,
    );
    const value = page.getByLabel(form.value, { exact: true });
    await expect(value).toHaveValue(/^12[.,]50?$/);
    await value.fill('15.25');
    await saveButton(page).click();
    await expect(toast(page, messages().Admin.form.saved)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(form.value, { exact: true })).toHaveValue(
      /^15[.,]25$/,
    );
  });
});
