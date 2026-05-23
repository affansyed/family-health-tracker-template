import { test, expect } from '@playwright/test';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const ADMIN_ACCESS_ID = process.env.E2E_ADMIN_ACCESS_ID || '';

test.use({ viewport: { width: 390, height: 844 } });

test('access screen is shown without an access ID', async ({ page }) => {
  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: /Family Health Tracker/i })).toBeVisible({ timeout: 15000 });
  await expect(page.getByPlaceholder(/Access ID/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Enter App/i })).toBeVisible();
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
