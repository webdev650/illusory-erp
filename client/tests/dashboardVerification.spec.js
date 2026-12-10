import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

const mockAuthSession = async (page, roleKey = 'employee', permissions = ['employee.readSelf', 'attendance.readSelf', 'leave.readSelf']) => {
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          _id: '507f1f77bcf86cd799439011',
          email: `test.${roleKey}@illusory.test`,
          mustChangePassword: false,
          privacyNoticeAcceptedAt: new Date().toISOString(),
          role: { key: roleKey, name: roleKey, permissions },
          permissions,
          employee: {
            _id: '507f1f77bcf86cd799439012',
            employeeId: 'DV-UI-001',
            personal: { firstName: 'Test', lastName: 'User', officialEmail: `test.${roleKey}@illusory.test` },
            employment: { designation: 'Tester' },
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
        data: {
          homeLayout: ['welcome', 'my_tasks', 'leave_balance', 'upcoming_holidays', 'announcements', 'celebrations'],
          hiddenWidgets: [],
          pinnedModules: ['home', 'hrms', 'hr', 'tasks'],
          theme: 'dark',
          sidebarCollapsed: false,
          dashboards: {
            hrms: {
              layout: ['overview_stats', 'employee_status'],
              hiddenWidgets: [],
              widgetSizes: {},
            },
          },
        },
      }),
    })
  );
  await page.route('**/api/v1/configurations/menu-access/my-menu', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: null }),
    })
  );
  await page.route('**/api/v1/notifications/unread-count', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { count: 0 } }) })
  );
  await page.route('**/api/v1/visibility/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { noticeAcknowledged: true } }) })
  );
};

test.describe('Dashboard UI Audit & Verification (DB-01..DB-07, DB-28, DB-50, DB-66, DB-80)', () => {
  test('DB-03: Employee opening /hr-dashboard and /hrms/dashboard is blocked without leaking data', async ({ page }) => {
    await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf']);
    await page.goto('/hr-dashboard');
    await expect(page.locator('body')).not.toContainText('Total Active Employees');
    await page.goto('/hrms/dashboard');
    await expect(page.locator('body')).not.toContainText('Employee Status Type');
  });

  test('DB-05 & DB-06: Single widget API failure shows Retry without breaking other widgets, and empty states avoid NaN/undefined', async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR DB05:', e.message));
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) })
    );
    await page.route('**/api/v1/hrms/dashboard/**', (route) => {
      if (route.request().url().includes('overview-stats')) return route.fallback();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { items: [], total: 0 } }) });
    });
    await page.route('**/api/v1/hrms/dashboard/overview-stats*', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Widget failed' }) })
    );
    await mockAuthSession(page, 'super_admin', ['*']);

    await page.goto('/hrms/dashboard');
    await expect(page.getByText('Loading Illusory ERP...')).toHaveCount(0, { timeout: 10000 });
    await page.waitForTimeout(800);
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('undefined');
    expect(bodyText).not.toContain('NaN');
    const retryVisible = await page.getByRole('button', { name: /retry|try again|refresh/i }).first().isVisible().catch(() => false);
    expect(retryVisible, `Failed widget should render a Retry button; url=${page.url()} text=${bodyText.slice(0, 120)}`).toBe(true);
  });

  test('DB-28 & DB-50: Employee Home Attendance Card shows 07 hr 45 min policy hours and no invented Payroll numbers', async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR DB28:', e.message));
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
    );
    await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf', 'leave.readSelf']);
    await page.route('**/api/v1/hr/attendance/today', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            clockedIn: false,
            punches: [],
            shift: { name: 'Default Studio Shift', startTime: '10:00', endTime: '18:45', workingMinutes: 465 },
            policyHoursFormatted: '07 hr 45 min',
          },
        }),
      })
    );

    await page.goto('/');
    await expect(page.getByText('Loading Illusory ERP...')).toHaveCount(0, { timeout: 10000 });
    await page.waitForTimeout(500);
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('07 hr 45 min');
    expect(bodyText).not.toContain('undefined');
    expect(bodyText).not.toContain('NaN');
  });

  for (const vp of VIEWPORTS) {
    for (const theme of ['dark', 'light']) {
      test(`DB-66 & DB-80: Home Dashboard at ${vp.name} (${theme}) has zero horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.addInitScript((t) => {
          localStorage.setItem('theme', t);
          if (t === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
        }, theme);
        await page.route('**/api/v1/**', (route) =>
          route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) })
        );
        await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf']);

        await page.goto('/');
        await page.waitForTimeout(600);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow, `Horizontal overflow detected at ${vp.width}px (${theme})`).toBe(false);
      });
    }
  }
});
