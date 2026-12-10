import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

const mockEmployeeSession = async (page) => {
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
          _id: '507f1f77bcf86cd799439021',
          email: 'ep.ui@illusory.test',
          mustChangePassword: false,
          privacyNoticeAcceptedAt: new Date().toISOString(),
          role: { key: 'employee', name: 'Employee', permissions: ['employee.readSelf', 'employee.updateSelf'] },
          employee: {
            _id: '507f1f77bcf86cd799439022',
            employeeId: 'IDS-E26-TEST1',
            personal: { firstName: 'Test', lastName: 'Employee', officialEmail: 'ep.ui@illusory.test', phone: '9876543210' },
            employment: { designation: 'Designer', joiningDate: '2025-07-06T00:00:00.000Z', reportingManager: null },
          },
        },
      }),
    })
  );
  await page.route('**/api/v1/employees/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          _id: '507f1f77bcf86cd799439022',
          employeeId: 'IDS-E26-TEST1',
          personal: { firstName: 'Test', lastName: 'Employee', officialEmail: 'ep.ui@illusory.test', phone: '9876543210' },
          statutory: { pan: 'XXXXXX234F', aadhaar: 'XXXXXXXX9012' },
          bankDetails: { accountNumber: 'XXXXXXXX1098', ifsc: 'HDFC0001234', bankName: 'HDFC' },
          employment: { designation: 'Designer', joiningDate: '2025-07-06T00:00:00.000Z', reportingManager: null },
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
        data: { homeLayout: ['welcome'], hiddenWidgets: [], pinnedModules: ['home'], theme: 'dark', dashboards: {} },
      }),
    })
  );
  await page.route('**/api/v1/configurations/menu-access/my-menu', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: null }) })
  );
};

test.describe('Employee Profile UI Audit (EP-01..EP-09, EP-50, EP-81..EP-82)', () => {
  for (const vp of VIEWPORTS) {
    for (const theme of ['dark', 'light']) {
      test(`EP-81: My Profile at ${vp.name} (${theme}) has zero horizontal overflow and no NaN/undefined`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.addInitScript((t) => {
          localStorage.setItem('theme', t);
          if (t === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
        }, theme);
        await mockEmployeeSession(page);

        await page.goto('/profile');
        await expect(page.getByText('Loading Illusory ERP...')).toHaveCount(0, { timeout: 10000 });
        await page.waitForTimeout(500);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow, `Horizontal overflow on /profile at ${vp.width}px (${theme})`).toBe(false);
        const text = await page.locator('body').innerText();
        expect(text).not.toContain('undefined');
        expect(text).not.toContain('NaN');
      });
    }
  }
});
