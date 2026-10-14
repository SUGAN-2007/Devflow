// @ts-check
import { test, expect } from '@playwright/test';

test('has title and root container', async ({ page }) => {
  await page.goto('/');

  // Expect HTML title to contain GitLytics or DevFlow
  await expect(page).toHaveTitle(/GitLytics|DevFlow|Vite/i);

  // Expect root app container to be mounted
  const root = page.locator('#root');
  await expect(root).toBeVisible();
});
