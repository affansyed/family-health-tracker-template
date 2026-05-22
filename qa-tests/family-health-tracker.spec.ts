import { test, expect } from '@playwright/test';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const ADMIN_ACCESS_ID = process.env.E2E_ADMIN_ACCESS_ID || '';

test.use({ viewport: { width: 390, height: 844 } });

test('guest workflow: isolated login, add reading, dashboard/history/trends, logout', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Continue as Guest Demo/i }).click();
  await expect(page.getByText(/Guest mode/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: /Add New Reading/i })).toBeVisible();

  await page.getByRole('button', { name: /^Add$/i }).click();
  await expect(page.getByText(/Capture Your Vitals/i)).toBeVisible();
  await page.getByPlaceholder('e.g. 120').fill('128');
  await page.getByPlaceholder('e.g. 80').fill('78');
  await page.getByPlaceholder('e.g. 72').fill('74');
  await page.getByPlaceholder('e.g. 98').fill('97');
  await page.getByRole('button', { name: /Save Reading/i }).click();
  await expect(page.getByText(/Saved BP 128\/78/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Guest mode/i)).toBeVisible({ timeout: 10000 });
  await expect(page.getByText(/128\/78/i).first()).toBeVisible({ timeout: 15000 });

  await page.getByRole('button', { name: /Trends/i }).click();
  await expect(page.getByText(/Vitals Trends/i)).toBeVisible();
  await expect(page.getByText(/Blood Pressure/i)).toBeVisible();

  await page.locator('header button').last().click();
  await expect(page.getByPlaceholder(/Access ID/i)).toBeVisible({ timeout: 15000 });

  await page.getByRole('button', { name: /Continue as Guest Demo/i }).click();
  await expect(page.getByText(/Guest mode/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/128\/78/i)).toHaveCount(0, { timeout: 5000 });

  const seriousErrors = consoleErrors.filter(e => !/favicon|ResizeObserver|Firestore.*offline/i.test(e));
  expect(seriousErrors).toEqual([]);
});

test.describe('admin workflows', () => {
  test.skip(!ADMIN_ACCESS_ID, 'Set E2E_ADMIN_ACCESS_ID to run admin tests.');

  test('admin mobile access: admin nav visible, import UI visible, add/delete access code works', async ({ page }) => {
    await page.goto(BASE);
    await page.waitForLoadState('networkidle');
    await page.getByPlaceholder(/Access ID/i).fill(ADMIN_ACCESS_ID);
    await page.getByRole('button', { name: /Enter App/i }).click();
    await expect(page.getByText(/Your latest logged readings/i)).toBeVisible({ timeout: 15000 });

    await expect(page.getByRole('button', { name: /Admin/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Admin/i }).click();
    await expect(page.getByRole('heading', { name: /^Admin$/i })).toBeVisible();
    await expect(page.getByText(/Import SmartBP CSV/i)).toBeVisible();

    const accessId = `qa${Date.now()}`;
    await page.getByPlaceholder('Access ID').fill(accessId);
    await page.getByPlaceholder('Display name').fill('QA Temp User');
    await page.getByRole('button', { name: /Save Access ID/i }).click();
    await expect(page.getByText(new RegExp(`Saved access ID ${accessId}`, 'i'))).toBeVisible({ timeout: 15000 });

    page.once('dialog', dialog => dialog.accept());
    await page.locator('tr', { hasText: accessId }).getByRole('button', { name: /Delete/i }).click();
    await expect(page.getByText(new RegExp(`Deleted access ID ${accessId}`, 'i'))).toBeVisible({ timeout: 15000 });
  });
});
