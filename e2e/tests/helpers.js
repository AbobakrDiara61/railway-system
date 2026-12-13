import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const EVIDENCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/testing/evidence/e2e');

/** Full-page screenshot saved as test evidence, named after the test case. */
export const evidence = (page, name) =>
    page.screenshot({ path: path.join(EVIDENCE, `${name}.jpg`), fullPage: true, type: 'jpeg', quality: 70 });

/** Sign in through the login form (FR-02). */
export async function login(page, email, password) {
    await page.goto('/login');
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('••••••••').fill(password);
    await page.locator('form button[type="submit"]').click();
    await expect(page).not.toHaveURL(/\/login/);
}

/** A unique, valid test identity, so the suite can run again without clashes. */
export function newIdentity() {
    const stamp = String(Date.now());
    return {
        first: 'E2E',
        last: `Tester${stamp.slice(-4)}`,
        email: `e2e-${stamp}@test.eg`,
        password: 'E2eTest123!',
        nationalId: `2${stamp.slice(-13).padStart(13, '0')}`,
    };
}
