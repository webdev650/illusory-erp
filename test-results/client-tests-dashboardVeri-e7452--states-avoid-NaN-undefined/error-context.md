# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: client\tests\dashboardVerification.spec.js >> Dashboard UI Audit & Verification (DB-01..DB-07, DB-28, DB-50, DB-66, DB-80) >> DB-05 & DB-06: Single widget API failure shows Retry without breaking other widgets, and empty states avoid NaN/undefined
- Location: client\tests\dashboardVerification.spec.js:59:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/hrms/dashboard", waiting until "load"

```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | 
  3   | const VIEWPORTS = [
  4   |   { name: 'mobile-360', width: 360, height: 800 },
  5   |   { name: 'mobile-390', width: 390, height: 844 },
  6   |   { name: 'tablet-768', width: 768, height: 1024 },
  7   |   { name: 'desktop-1440', width: 1440, height: 900 },
  8   | ];
  9   | 
  10  | const mockAuthSession = async (page, roleKey = 'employee', permissions = ['employee.readSelf', 'attendance.readSelf', 'leave.readSelf']) => {
  11  |   await page.route('**/api/v1/auth/me', (route) =>
  12  |     route.fulfill({
  13  |       status: 200,
  14  |       contentType: 'application/json',
  15  |       body: JSON.stringify({
  16  |         success: true,
  17  |         data: {
  18  |           user: {
  19  |             _id: '507f1f77bcf86cd799439011',
  20  |             email: `test.${roleKey}@illusory.test`,
  21  |             mustChangePassword: false,
  22  |             role: { key: roleKey, name: roleKey, permissions },
  23  |             employee: {
  24  |               _id: '507f1f77bcf86cd799439012',
  25  |               employeeId: 'DV-UI-001',
  26  |               personal: { firstName: 'Test', lastName: 'User', officialEmail: `test.${roleKey}@illusory.test` },
  27  |               employment: { designation: 'Tester' },
  28  |             },
  29  |           },
  30  |           role: { key: roleKey, name: roleKey, permissions },
  31  |           permissions,
  32  |         },
  33  |       }),
  34  |     })
  35  |   );
  36  |   await page.route('**/api/v1/preferences', (route) =>
  37  |     route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {} }) })
  38  |   );
  39  |   await page.route('**/api/v1/config/menu-access/my-menu', (route) =>
  40  |     route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { entries: [] } }) })
  41  |   );
  42  |   await page.route('**/api/v1/notifications/unread-count', (route) =>
  43  |     route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { count: 0 } }) })
  44  |   );
  45  |   await page.route('**/api/v1/visibility/me', (route) =>
  46  |     route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { noticeAcknowledged: true } }) })
  47  |   );
  48  | };
  49  | 
  50  | test.describe('Dashboard UI Audit & Verification (DB-01..DB-07, DB-28, DB-50, DB-66, DB-80)', () => {
  51  |   test('DB-03: Employee opening /hr-dashboard and /hrms/dashboard is blocked without leaking data', async ({ page }) => {
  52  |     await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf']);
  53  |     await page.goto('/hr-dashboard');
  54  |     await expect(page.locator('body')).not.toContainText('Total Active Employees');
  55  |     await page.goto('/hrms/dashboard');
  56  |     await expect(page.locator('body')).not.toContainText('Employee Status Type');
  57  |   });
  58  | 
  59  |   test('DB-05 & DB-06: Single widget API failure shows Retry without breaking other widgets, and empty states avoid NaN/undefined', async ({ page }) => {
  60  |     await mockAuthSession(page, 'super_admin', ['*']);
  61  |     await page.route('**/api/v1/hrms-dashboard/overview-stats*', (route) =>
  62  |       route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Widget failed' }) })
  63  |     );
  64  |     await page.route('**/api/v1/hrms-dashboard/**', (route) => {
  65  |       if (route.request().url().includes('overview-stats')) return;
  66  |       return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { items: [], total: 0 } }) });
  67  |     });
  68  | 
> 69  |     await page.goto('/hrms/dashboard');
      |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  70  |     await page.waitForTimeout(800);
  71  |     const bodyText = await page.locator('body').innerText();
  72  |     expect(bodyText).not.toContain('undefined');
  73  |     expect(bodyText).not.toContain('NaN');
  74  |     const retryVisible = await page.getByRole('button', { name: /retry/i }).first().isVisible().catch(() => false);
  75  |     expect(retryVisible, 'Failed widget should render a Retry button').toBe(true);
  76  |   });
  77  | 
  78  |   test('DB-28 & DB-50: Employee Home Attendance Card shows 07 hr 45 min policy hours and no invented Payroll numbers', async ({ page }) => {
  79  |     await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf', 'leave.readSelf']);
  80  |     await page.route('**/api/v1/hr/attendance/today', (route) =>
  81  |       route.fulfill({
  82  |         status: 200,
  83  |         contentType: 'application/json',
  84  |         body: JSON.stringify({
  85  |           success: true,
  86  |           data: {
  87  |             clockedIn: false,
  88  |             punches: [],
  89  |             shift: { name: 'Default Studio Shift', startTime: '10:00', endTime: '18:45', workingMinutes: 465 },
  90  |             policyHoursFormatted: '07 hr 45 min',
  91  |           },
  92  |         }),
  93  |       })
  94  |     );
  95  |     await page.route('**/api/v1/**', (route) => {
  96  |       const url = route.request().url();
  97  |       if (url.includes('/auth/me') || url.includes('/preferences') || url.includes('/my-menu') || url.includes('/unread-count') || url.includes('/visibility/me') || url.includes('/attendance/today')) {
  98  |         return;
  99  |       }
  100 |       return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) });
  101 |     });
  102 | 
  103 |     await page.goto('/');
  104 |     await page.waitForTimeout(800);
  105 |     const bodyText = await page.locator('body').innerText();
  106 |     expect(bodyText).toContain('07 hr 45 min');
  107 |     expect(bodyText).not.toContain('undefined');
  108 |     expect(bodyText).not.toContain('NaN');
  109 |   });
  110 | 
  111 |   for (const vp of VIEWPORTS) {
  112 |     for (const theme of ['dark', 'light']) {
  113 |       test(`DB-66 & DB-80: Home Dashboard at ${vp.name} (${theme}) has zero horizontal overflow`, async ({ page }) => {
  114 |         await page.setViewportSize({ width: vp.width, height: vp.height });
  115 |         await page.addInitScript((t) => {
  116 |           localStorage.setItem('theme', t);
  117 |           if (t === 'dark') document.documentElement.classList.add('dark');
  118 |           else document.documentElement.classList.remove('dark');
  119 |         }, theme);
  120 |         await mockAuthSession(page, 'employee', ['employee.readSelf', 'attendance.readSelf']);
  121 |         await page.route('**/api/v1/**', (route) => {
  122 |           const url = route.request().url();
  123 |           if (url.includes('/auth/me') || url.includes('/preferences') || url.includes('/my-menu') || url.includes('/unread-count') || url.includes('/visibility/me')) {
  124 |             return;
  125 |           }
  126 |           return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) });
  127 |         });
  128 | 
  129 |         await page.goto('/');
  130 |         await page.waitForTimeout(600);
  131 |         const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  132 |         expect(overflow, `Horizontal overflow detected at ${vp.width}px (${theme})`).toBe(false);
  133 |       });
  134 |     }
  135 |   }
  136 | });
  137 | 
```