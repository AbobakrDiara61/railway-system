// NFR-P03: the search results page renders within 2 s after the API data
// arrives, and filtering, sorting and paging run in the browser (no new requests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { evidence, login } from './helpers.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/testing/evidence/performance');

test('E2E-09 Search results render within 2 s of the data; filters, sort and paging send no requests (NFR-P03)', async ({ page }) => {
    await login(page, 'passenger@rail.eg', 'Passenger123!');

    const runs = [];
    for (let i = 0; i < 5; i += 1) {
        await page.goto('/trains/search');
        // Time from the end of the search response to the first rendered result, both on the page's clock.
        const renderedAt = await page.waitForFunction(() =>
            [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Select Seats')) && performance.now(),
        null, { polling: 'raf' }).then((h) => h.jsonValue());
        const responseEnd = await page.evaluate(() =>
            performance.getEntriesByType('resource').filter((e) => e.name.includes('/api/journeys/search')).at(-1)?.responseEnd);
        const results = await page.getByText(/results found/).innerText();
        runs.push({ renderMs: +(renderedAt - responseEnd).toFixed(1), results });
    }

    // Client-side filtering, sorting and paging: count API calls while using them.
    const apiCalls = [];
    page.on('request', (r) => { if (r.url().includes('/api/journeys')) apiCalls.push(r.url()); });
    await page.locator('label', { hasText: 'Express' }).locator('input').check();
    await page.locator('label', { hasText: 'Economy' }).locator('input').check();
    await page.getByRole('button', { name: 'Morning' }).click();
    await page.locator('select').filter({ has: page.locator('option', { hasText: 'Departure time' }) }).selectOption({ index: 1 });
    await page.getByPlaceholder('From').fill('Cairo');
    await page.getByPlaceholder('Search train number, route…').fill('EX');
    await page.getByRole('button', { name: 'Clear all' }).click();
    const next = page.locator('button:has(svg.lucide-chevron-right)').last();
    if (await next.isEnabled()) await next.click();
    await page.waitForTimeout(500);
    await evidence(page, 'E2E-09-search-client-side');

    const worst = Math.max(...runs.map((r) => r.renderMs));
    const result = {
        requirement: 'NFR-P03: search results render within 2 s after receiving API data; filtering, sorting and paging issue no further requests',
        renderRuns: runs,
        worstRenderMs: worst,
        limitMs: 2000,
        requestsDuringFilterSortPage: apiCalls.length,
        pass: worst < 2000 && apiCalls.length === 0,
        date: new Date().toISOString(),
    };
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'nfr-p03-results.json'), `${JSON.stringify(result, null, 2)}\n`);

    expect(worst).toBeLessThan(2000);
    expect(apiCalls).toEqual([]);
});
