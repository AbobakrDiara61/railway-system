// System tests (E2E) for the main passenger flow:
// register → sign out → sign in → search → choose a seat → pay → ticket with QR → cancel.
// The flow runs in one browser session, in order; each step saves a screenshot.
import { test, expect } from '@playwright/test';
import { evidence, login, newIdentity } from './helpers.js';

test.describe.configure({ mode: 'serial' });

const user = newIdentity();
let page;
let bookingId;

test.beforeAll(async ({ browser }) => { page = await browser.newPage(); });

test.afterAll(async () => {
    // Clean-up: the test account and its bookings are removed (FR-05).
    await page.request.delete('/api/auth/delete-account');
    await page.close();
});

test('E2E-01 Register a new passenger account (FR-01)', async () => {
    await page.goto('/register');
    await page.getByPlaceholder('Ahmed').fill(user.first);
    await page.getByPlaceholder('Hassan').fill(user.last);
    await page.getByPlaceholder('you@example.com').fill(user.email);
    await page.getByPlaceholder('+20 10 0000 0000').fill('01001234567');
    await page.locator('input[type="date"]').fill('1999-01-01');
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.getByPlaceholder('Min. 8 characters').fill(user.password);
    await page.getByPlaceholder('Re-enter password').fill(user.password);
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.getByPlaceholder('29901011234567').fill(user.nationalId);
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.getByPlaceholder('Cairo').fill('Giza');
    await page.getByPlaceholder('El-Tahrir Street').fill('Pyramids Road');
    await page.locator('input[type="checkbox"]').check();
    await evidence(page, 'E2E-01a-register-form');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText('Account created!')).toBeVisible();
    await evidence(page, 'E2E-01b-registered');
});

test('E2E-02 Sign out, then sign in with the new account (FR-02, FR-03)', async () => {
    await page.getByRole('button', { name: new RegExp(user.first) }).first().click();
    await page.getByRole('button', { name: 'Sign Out' }).click();
    // Sign-out ends on /login. Matching "/" as well let the test move on before
    // sign-out had finished, which made this case flaky (OBS-04).
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();

    await login(page, user.email, user.password);
    await expect(page.getByRole('button', { name: new RegExp(user.first) }).first()).toBeVisible();
    await evidence(page, 'E2E-02-signed-in');
});

test('E2E-03 Search Cairo → Alexandria journeys (FR-07)', async () => {
    await page.goto('/');
    await page.getByLabel('Origin city').selectOption('Cairo');
    await page.getByLabel('Destination city').selectOption('Alexandria');
    // Tomorrow, so the result never depends on the time of day the suite runs.
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    await page.locator('input[type="date"]').fill(tomorrow);
    await page.getByRole('button', { name: 'Search Trains' }).click();

    await expect(page).toHaveURL(/\/trains\/search/);
    await expect(page.getByRole('heading', { name: 'Train Search Results' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Select Seats' }).first()).toBeVisible();
    await evidence(page, 'E2E-03-search-results');
});

test('E2E-04 Choose a seat and pay by card (FR-08, FR-09)', async () => {
    await page.getByRole('button', { name: 'Select Seats' }).first().click();
    await expect(page).toHaveURL(/\/journeys\/\d+/);

    const freeSeat = page.locator('button.seat-available:not([disabled])').first();
    await freeSeat.click();
    await expect(page.locator('button.seat-selected')).toHaveCount(1);
    await evidence(page, 'E2E-04a-seat-selected');
    await page.getByRole('button', { name: 'Proceed to Book' }).click();

    await expect(page).toHaveURL(/\/booking\/\d+/);
    await page.getByRole('button', { name: 'Continue' }).click(); // step 1: route summary
    await page.getByPlaceholder('e.g. Ahmed Hassan').fill(`${user.first} ${user.last}`);
    await page.getByPlaceholder('14-digit National ID').fill(user.nationalId);
    await page.getByRole('button', { name: 'Continue' }).click(); // step 2: passengers

    await page.getByRole('button', { name: /CREDIT CARD/ }).click();
    await page.getByPlaceholder('0000 0000 0000 0000').fill('4111 1111 1111 1111');
    await page.locator('select:has(option[value=""]:text("MM/YYYY"))').selectOption({ index: 1 });
    await page.getByPlaceholder('123', { exact: true }).fill('123');
    await page.getByPlaceholder('A. Hassan').fill(`${user.first} ${user.last}`);
    await evidence(page, 'E2E-04b-payment');
    await page.getByRole('button', { name: /CONFIRM PAYMENT/ }).click();

    await expect(page.getByRole('button', { name: 'View Ticket' })).toBeVisible();
    bookingId = (await page.getByText(/^#\d+$/).first().innerText()).slice(1);
    await evidence(page, 'E2E-04c-booking-confirmed');
});

test('E2E-05 Open the ticket and see its QR code (FR-12)', async () => {
    await page.getByRole('button', { name: 'View Ticket' }).click();
    await expect(page).toHaveURL(new RegExp(`/my-bookings/${bookingId}$`));
    await expect(page.getByText('Present this QR code at the gate')).toBeVisible();
    await expect(page.locator('svg').filter({ has: page.locator('path') }).last()).toBeVisible();
    await evidence(page, 'E2E-05-ticket-qr');
});

test('E2E-06 Cancel the booking from My Trips (FR-10, FR-11)', async () => {
    await page.goto('/my-bookings');
    await expect(page.getByText(`#${bookingId}`).first()).toBeVisible();
    await evidence(page, 'E2E-06a-my-trips');

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await expect(page.getByText('Booking cancelled')).toBeVisible();
    await evidence(page, 'E2E-06b-cancelled');

    const res = await page.request.get(`/api/bookings/${bookingId}`);
    const tickets = (await res.json()).data;
    expect(tickets.length).toBeGreaterThan(0);
    for (const ticket of tickets) {
        expect(ticket.status).toBe('cancelled');        // booking
        expect(ticket.ticket_status).toBe('cancelled'); // its tickets (NFR-R03)
    }
});
