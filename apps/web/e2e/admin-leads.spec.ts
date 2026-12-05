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
});

const client = { name: 'Olena Koval', phone: '+380 67 123 45 67' };

async function submitLead(page: Page) {
  const created = await page.evaluate(async (lead) => {
    const response = await fetch('/api/v1/public/leads', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        ...lead,
        email: '',
        locale: 'en',
        consent: { accepted: true, text: 'I agree' },
      }),
    });
    return (await response.json()) as { leadNumber: number };
  }, client);
  return created.leadNumber;
}

const newLeadsCount = async (page: Page) => {
  await page.goto(`/${locale()}/admin`);
  const link = page.locator('main a[href$="/admin/leads?status=NEW"]');
  const text = await link.innerText();
  return Number(text.match(/\d+/)?.[0] ?? 0);
};

const section = (page: Page, title: string) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('shows a new lead in the counter and the list, then works it', async ({
  page,
}) => {
  const { AdminLeads, Admin } = messages();
  const { detail, list } = AdminLeads;
  await loginAs(page, 'admin');
  const before = await newLeadsCount(page);

  const number = await submitLead(page);
  expect(await newLeadsCount(page)).toBe(before + 1);

  await page.goto(`/${locale()}/admin/leads`);
  const numberLink = page.getByRole('link', {
    name: list.number.replace('{number}', String(number)),
    exact: true,
  });
  await expect(numberLink).toBeVisible();
  await expect(page.getByText(client.name, { exact: true })).toBeVisible();

  await numberLink.click();
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: detail.title.replace('{number}', String(number)),
    }),
  ).toBeVisible();
  await expect(page.getByText(client.phone, { exact: true })).toBeVisible();

  const snapshot = page.getByRole('link', {
    name: /^(Open calculation|Відкрити розрахунок)/,
  });
  await expect(snapshot).toHaveAttribute(
    'href',
    /\/calculations\/[^/]+\/v\/\d+$/,
  );
  await expect(snapshot).toHaveAttribute('target', '_blank');

  await page
    .getByLabel(detail.status.label)
    .selectOption({ value: 'IN_PROGRESS' });
  await page
    .getByRole('button', { name: detail.status.apply, exact: true })
    .click();
  const history = section(page, detail.sections.history);
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByRole('listitem').last()).toContainText(
    Admin.status.IN_PROGRESS,
  );

  const note = 'Agreed a visit on Friday';
  await page.getByLabel(detail.notes.label).fill(note);
  await page
    .getByRole('button', { name: detail.notes.add, exact: true })
    .click();
  await expect(
    section(page, detail.sections.notes).getByText(note, { exact: true }),
  ).toBeVisible();
  await expect(history.getByRole('listitem')).toHaveCount(2);

  expect(await newLeadsCount(page)).toBe(before);
});

test('hides full contact details from a demo session', async ({ page }) => {
  const { AdminLeads } = messages();
  const { detail } = AdminLeads;
  await loginAs(page, 'demo');
  await page.goto(`/${locale()}/admin/leads`);
  await expect(page.getByText('T•••', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Test Client', { exact: true })).toHaveCount(0);
  await expect(page.getByText('+380 00 000 00 01')).toHaveCount(0);

  await page.goto(`/${locale()}/admin/leads/${adminIds.leads.new}`);
  await expect(page.getByText(detail.comment.hiddenInDemo)).toBeVisible();
  await expect(page.getByText('Test Client')).toHaveCount(0);
  await expect(page.getByText('client1@example.com')).toHaveCount(0);
  await expect(page.getByText('+380 00 000 00 01')).toHaveCount(0);
  await expect(page.getByText('Please call after 18:00.')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: detail.status.apply, exact: true }),
  ).toBeDisabled();
});
