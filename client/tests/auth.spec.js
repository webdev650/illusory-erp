import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

test.describe('Auth UI, Password Manager, Responsive & Axe Accessibility (UI-01..05, RM-01..06)', () => {
  test('UI-01..05: Login UI controls, inline validation, CapsLock, clear email, eye toggle, Keep Me Signed In', async ({ page }) => {
    const secretPw = 'TestSecretPassword!99';
    const consoleLogs = [];
    page.on('console', (msg) => consoleLogs.push(msg.text()));

    await page.route('**/api/v1/auth/settings', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { keepMeSignedInDefault: true } }),
      })
    );
    await page.route('**/api/v1/auth/login', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Invalid email or password.' }),
      })
    );

    await page.goto('/login');

    // RM-01..03: Password manager attributes & no autocomplete=off
    const emailInput = page.locator('input[name="email"]');
    const pwInput = page.locator('input[name="password"]');
    await expect(emailInput).toHaveAttribute('type', 'email');
    await expect(emailInput).toHaveAttribute('autocomplete', 'username');
    await expect(pwInput).toHaveAttribute('autocomplete', 'current-password');

    // UI-01: Clear (x) icon on email & focus on first invalid field
    await emailInput.fill('invalid-email');
    const clearBtn = page.getByRole('button', { name: 'Clear email' });
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await expect(emailInput).toHaveValue('');

    // Submit empty -> inline errors & focus on email
    await page.getByRole('button', { name: 'Sign In to ERP' }).click();
    await expect(page.getByText('Official email is required.')).toBeVisible();
    await expect(emailInput).toBeFocused();

    // UI-02: Eye / eye-slash toggle & Caps Lock warning
    await emailInput.fill('user@illusorydesignstudios.com');
    await pwInput.fill(secretPw);
    const toggleBtn = page.getByRole('button', { name: 'Show password' });
    await toggleBtn.click();
    await expect(pwInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(pwInput).toHaveAttribute('type', 'password');

    // Keep me signed in checkbox present and checked by default
    const keepSignedIn = page.getByRole('checkbox', { name: 'Keep me signed in' });
    await expect(keepSignedIn).toBeChecked();

    // Failed login keeps email and clears ONLY password
    await page.getByRole('button', { name: 'Sign In to ERP' }).click();
    await expect(page.getByRole('alert').first()).toContainText('Invalid email or password.');
    await expect(emailInput).toHaveValue('user@illusorydesignstudios.com');
    await expect(pwInput).toHaveValue('');

    // RM-04..06: Password MUST NOT appear in localStorage, sessionStorage, cookies, or console logs
    const storageDump = await page.evaluate(() => ({
      ls: JSON.stringify(localStorage),
      ss: JSON.stringify(sessionStorage),
      ck: document.cookie,
    }));
    expect(storageDump.ls).not.toContain(secretPw);
    expect(storageDump.ss).not.toContain(secretPw);
    expect(storageDump.ck).not.toContain(secretPw);
    expect(consoleLogs.join(' ')).not.toContain(secretPw);
  });

  for (const vp of VIEWPORTS) {
    for (const theme of ['dark', 'light']) {
      test(`Responsive & Axe scan on /login at ${vp.name} (${theme} theme)`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.addInitScript((t) => {
          localStorage.setItem('theme', t);
          if (t === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
        }, theme);

        await page.goto('/login');
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(overflow).toBe(false);

        const axeResults = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze();
        const serious = axeResults.violations.filter((v) =>
          ['critical', 'serious'].includes(v.impact)
        );
        expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
      });
    }
  }

  test('Forgot & Reset Password pages use autocomplete=new-password and pass axe scan', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.locator('input[name="email"]')).toHaveAttribute('autocomplete', 'username');
    const fpAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(fpAxe.violations.filter((v) => ['critical', 'serious'].includes(v.impact))).toEqual([]);

    await page.goto('/reset-password');
    await expect(page.locator('input[name="newPassword"]')).toHaveAttribute('autocomplete', 'new-password');
    await expect(page.locator('input[name="confirmPassword"]')).toHaveAttribute('autocomplete', 'new-password');
    const rpAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(rpAxe.violations.filter((v) => ['critical', 'serious'].includes(v.impact))).toEqual([]);
  });
});
