import { test, expect } from '@playwright/test';

test.describe('General Application & Accessibility Checks', () => {
  test('Title, favicon, logo, login button, Privacy, Terms, Support & 404 page', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle(/Illusory ERP/);
    const faviconHref = await page.locator('link[rel="icon"]').getAttribute('href');
    expect(faviconHref).toBe('/logo.png');
    await expect(page.getByAltText(/Illusory/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign In to ERP' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Privacy Policy' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Terms & Conditions' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Support' })).toBeVisible();

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: /Privacy Policy/i })).toBeVisible();

    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: /Terms & Conditions/i })).toBeVisible();

    await page.goto('/this-route-does-not-exist-404');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Return to Home' })).toBeVisible();
  });

  test('Offline disconnection banner appears when network drops', async ({ page, context }) => {
    await page.goto('/login');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByRole('alert')).toContainText('You are offline');
    await context.setOffline(false);
  });
});
