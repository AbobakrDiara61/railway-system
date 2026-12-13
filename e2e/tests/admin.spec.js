// System tests (E2E) for administration and access control.
import { test, expect } from '@playwright/test';
import { evidence, login } from './helpers.js';

test('E2E-07 Admin adds a journey and it is stored (FR-17)', async ({ page }) => {
    await login(page, 'admin@rail.eg', 'Admin123!');
    await page.goto('/admin/journeys');
    await expect(page.getByRole('heading', { name: 'JOURNEY MANAGEMENT', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'ADD JOURNEY' }).click();

    // A slot 60 days ahead at an unusual time, so it cannot overlap the seeded timetable.
    const day = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
    const selectAfter = (label) => page.locator(`label:text-is("${label}") + select`);
    await selectAfter('Train').selectOption({ index: 1 });
    await selectAfter('Route').selectOption({ index: 1 });
    await page.locator('label:text-is("Departure") + input').fill(`${day}T03:17`);
    await page.locator('label:text-is("Arrival") + input').fill(`${day}T05:43`);
    await evidence(page, 'E2E-07a-add-journey-form');

    const created = page.waitForResponse((r) => r.url().endsWith('/api/journeys') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save Journey' }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const journeyId = (await response.json()).data.journey_id;

    await expect(page.getByText(/Journey (created|added)/i).first()).toBeVisible();
    await evidence(page, 'E2E-07b-journey-added');
    const stored = await (await page.request.get(`/api/journeys/${journeyId}`)).json();
    expect(stored.data.status).toBe('scheduled');

    // Clean-up through the API (FR-17 delete).
    expect((await page.request.delete(`/api/journeys/${journeyId}`)).status()).toBe(200);
});

test('E2E-08 A passenger cannot open the admin panel (FR-20)', async ({ page }) => {
    await login(page, 'passenger@rail.eg', 'Passenger123!');
    await page.goto('/admin/journeys');
    await expect(page).toHaveURL(/access-denied|\/$/);
    await evidence(page, 'E2E-08-access-denied');

    const api = await page.request.get('/api/users');
    expect(api.status()).toBe(403);
});
