// @ts-check
import { test, expect } from '@playwright/test';

test.describe('GitLytics End-to-End Test Suite', () => {
  test('landing & login page renders brand, heading, and GitHub OAuth button', async ({ page }) => {
    await page.goto('/');

    // 1. Verify Brand Header
    const brandTitle = page.locator('h1', { hasText: 'GitLytics' });
    await expect(brandTitle).toBeVisible();

    const workspaceLabel = page.getByText('Developer Workspace');
    await expect(workspaceLabel).toBeVisible();

    // 2. Verify Welcome Heading and Tagline
    const welcomeHeading = page.locator('h2', { hasText: 'Welcome to GitLytics' });
    await expect(welcomeHeading).toBeVisible();

    const tagline = page.getByText('Connect your version control profiles to track analytics');
    await expect(tagline).toBeVisible();

    // 3. Verify GitHub OAuth SSO button is enabled
    const githubBtn = page.getByRole('button', { name: /Continue with GitHub/i });
    await expect(githubBtn).toBeVisible();
    await expect(githubBtn).toBeEnabled();

    // 4. Verify Footer Security Badges
    await expect(page.getByText('Secure Authentication')).toBeVisible();
    await expect(page.getByText('Scopes Authorization')).toBeVisible();
  });

  test('unauthenticated protected routes redirect to login view', async ({ page }) => {
    // Attempt visiting protected dashboard
    await page.goto('/dashboard');

    // Should prompt for login / display GitLytics login card
    const githubBtn = page.getByRole('button', { name: /Continue with GitHub/i });
    await expect(githubBtn).toBeVisible();
  });

  test('mobile viewport renders responsively without horizontal overflow', async ({ page }) => {
    // Set viewport to mobile iPhone SE dimensions
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    // Check that login card is visible and fits inside the viewport
    const brand = page.locator('h1', { hasText: 'GitLytics' });
    await expect(brand).toBeVisible();

    // Verify page horizontal scroll width does not exceed viewport width
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);
  });
});
