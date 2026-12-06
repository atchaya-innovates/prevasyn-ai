import { expect, test } from '@playwright/test';

test.describe('PREVASYN End-to-End Evaluator Walkthrough', () => {
  test('health check responds ok and unauthenticated visits redirect to login', async ({
    page,
    request,
  }) => {
    const health = await request.get('/api/health');
    expect(health.ok()).toBeTruthy();
    const body = await health.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('prevasyn-ai');

    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Predict • Prevent • Preserve/i })).toBeVisible();
  });

  test('authenticated administrator can run analysis, explore all modules, and export reports', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Administrator/i }).click();
    await expect(page).toHaveURL('/');

    await expect(page.getByRole('heading', { name: 'Command Center' })).toBeVisible();
    await expect(page.getByText('Total Medicines Tracked')).toBeVisible();

    // Execute live deterministic analysis engine
    await page.getByRole('button', { name: /Run Supply Chain Analysis/i }).click();
    await expect(page.getByText('Latest Deterministic Analysis Execution')).toBeVisible();

    // Navigate to Inventory
    await page.getByRole('link', { name: 'Medicine Inventory' }).click();
    await expect(page).toHaveURL('/inventory');
    await expect(page.getByText('Medicine X (Ceftriaxone 1g IV)').first()).toBeVisible();

    // Navigate to Stockout Predictions
    await page.getByRole('link', { name: 'Stockout Predictions' }).click();
    await expect(page).toHaveURL('/predictions');
    await expect(page.getByText(/Transparent Calculation Basis/i).first()).toBeVisible();

    // Navigate to Expiry Intelligence
    await page.getByRole('link', { name: 'Expiry Intelligence' }).click();
    await expect(page).toHaveURL('/expiry');
    await expect(page.getByText(/FEFO Batch Queue/i)).toBeVisible();

    // Navigate to Smart Redistribution & exercise human approval workflow
    await page.getByRole('link', { name: 'Smart Redistribution' }).click();
    await expect(page).toHaveURL('/redistribution');
    await expect(page.getByText('RO-2026-001').first()).toBeVisible();
    const approveBtn = page.getByRole('button', { name: /^Approve$/i }).first();
    if (await approveBtn.isVisible()) {
      await approveBtn.click();
      await expect(page.getByRole('button', { name: /Dispatch Stock/i }).first()).toBeVisible();
      await page.getByRole('button', { name: /Dispatch Stock/i }).first().click();
      await expect(
        page.getByRole('button', { name: /Confirm Receipt & Reconcile/i }).first()
      ).toBeVisible();
      await page.getByRole('button', { name: /Confirm Receipt & Reconcile/i }).first().click();
    }

    // Navigate to Procurement Planner
    await page.getByRole('link', { name: 'Procurement Planner' }).click();
    await expect(page).toHaveURL('/procurement');
    await expect(page.getByText('PR-2026-001').first()).toBeVisible();

    // Navigate to Facilities, Notifications, Users, Settings
    await page.getByRole('link', { name: 'Facilities' }).click();
    await expect(page).toHaveURL('/facilities');
    await expect(page.getByText('Facility A — Metro General Hospital').first()).toBeVisible();

    await page.getByRole('link', { name: 'User Management' }).click();
    await expect(page).toHaveURL('/users');
    await expect(page.getByText('Dr. Elena Vance (Administrator)').first()).toBeVisible();

    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL('/settings');
    await expect(page.getByText('Enforced Healthcare Safety Rules')).toBeVisible();

    // Navigate to PREVASYN AI Assistant and run grounded query
    await page.getByRole('link', { name: 'PREVASYN AI' }).click();
    await expect(page).toHaveURL('/assistant');
    await page.getByRole('button', { name: /Ask PREVASYN/i }).click();
    await expect(page.getByText('Supporting Data').first()).toBeVisible();

    // Navigate to Reports & verify CSV export endpoint works
    await page.getByRole('link', { name: 'Reports & Audit' }).click();
    await expect(page).toHaveURL('/reports');
    const csvRes = await page.request.get('/api/reports/export?type=stockout');
    expect(csvRes.ok()).toBeTruthy();
    expect(await csvRes.text()).toContain('Facility,Medicine,SKU');
  });

  test('viewer role is blocked from executing mutations on API', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Viewer \(Read-Only\)/i }).click();
    await expect(page).toHaveURL('/');

    const runRes = await page.request.post('/api/analysis/run');
    expect(runRes.status()).toBe(403);

    const auditRes = await page.request.get('/api/audit-logs');
    expect(auditRes.status()).toBe(403);
  });
});
