import type { Page } from '@playwright/test';
import { test } from '@playwright/test';
import { catalogs, type Locale } from './keyboard';

const messages = () => catalogs[test.info().project.name as Locale];

export const saveButton = (page: Page) =>
  page.getByRole('button', { name: messages().Admin.form.save, exact: true });

export const toast = (page: Page, text: string) =>
  page
    .getByRole('region', { name: messages().Admin.toasts.label })
    .getByRole('status')
    .filter({ hasText: text });

export const section = (page: Page, title: string) =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
