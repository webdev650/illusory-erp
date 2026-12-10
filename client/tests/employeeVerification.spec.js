import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

const mockHRSession = async (page) => {
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) })
  );
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          _id: '507f1f77bcf86cd799439011',
          email: 'hr.test@illusory.test',
          mustChangePassword: false,
          privacyNoticeAcceptedAt: new Date().toISOString(),
          role: {
            key: 'hr',
            name: 'HR',
            permissions: ['employee.read', 'employee.create', 'employee.update', 'employee.export'],
          },
          employee: {
            _id: '507f1f77bcf86cd799439012',
            employeeId: 'EM-UI-001',
            personal: { firstName: 'HR', lastName: 'Tester', officialEmail: 'hr.test@illusory.test' },
          },
        },
      }),
    })
  );
  await page.route('**/api/v1/preferences', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { homeLayout: ['welcome'], hiddenWidgets: [], pinnedModules: ['home', 'hr'], theme: 'dark', dashboards: {} },
      }),
    })
  );
  await page.route('**/api/v1/configurations/menu-access/my-menu', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: null }) })
  );
  await page.route('**/api/v1/employees?*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { employees: [], pagination: { total: 0, page: 1, pages: 1, limit: 20 } },
      }),
    })
  );
};

test.describe('Employee Management UI Audit (EM-80..EM-81)', () => {
  for (const vp of VIEWPORTS) {
    for (const theme of ['dark', 'light']) {
      test(`EM-80 & EM-81: Employees list at ${vp.name} (${theme}) has zero horizontal overflow and no NaN/undefined`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.addInitScript((t) => {
          localStorage.setItem('theme', t);
          if (t === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
        }, theme);
        await mockHRSession(page);

        await page.goto('/employees');
        await expect(page.getByText('Loading Illusory ERP...')).toHaveCount(0, { timeout: 10000 });
        await page.waitForTimeout(500);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow, `Horizontal overflow on /employees at ${vp.width}px (${theme})`).toBe(false);
        const text = await page.locator('body').innerText();
        expect(text).not.toContain('undefined');
        expect(text).not.toContain('NaN');
      });
    }
  }
});
