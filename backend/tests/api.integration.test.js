// API integration tests — run against a LIVE backend + seeded DB.
//   API_BASE_URL=http://localhost:5000/api npm run test:integration
// Without API_BASE_URL every test is skipped (unit runs stay green).
// Seed accounts come from docker/seed.sql. Tests clean up after themselves
// (bookings are cancelled, the test journey is deleted).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_BASE_URL;
const skip = BASE ? false : 'Set API_BASE_URL=http://localhost:5000/api (needs seeded DB running)';

let passengerCookie, adminCookie, superCookie;
let journey, seats;

async function req(path, { method = 'GET', cookie, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') };
}

async function login(email, password) {
  const res = await req('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `login ${email} failed: ${JSON.stringify(res.json)}`);
  assert.match(res.setCookie ?? '', /accessToken=[^;]+;.*HttpOnly/i, 'session must be an HttpOnly accessToken cookie');
  return res.setCookie.split(';')[0];
}

const book = (cookie, seat, extra = {}) => req('/bookings', {
  method: 'POST', cookie,
  body: {
    journey_id: journey.journey_id,
    seats: [{ seat_id: seat.seat_id, passenger_name: 'Integ Tester', passenger_national_id: '29901011234567' }],
    payment_method: 'credit_card',
    payment_transaction_id: `TXN-IT-${Date.now()}`,
    ...extra,
  },
});

before(async () => {
  if (!BASE) return;
  passengerCookie = await login('passenger@rail.eg', 'Passenger123!');
  adminCookie = await login('manager@rail.eg', 'Admin123!');
  superCookie = await login('admin@rail.eg', 'Admin123!');
});

test('IT-01 every response uses the { success, message, data } envelope (NFR-M04)', { skip }, async () => {
  for (const { status, json } of [
    await req('/stations'),
    await req('/journeys/search', { cookie: passengerCookie }),
    await req('/no-such-route'),
    await req('/users', { cookie: passengerCookie }),
  ]) {
    assert.equal(typeof json.success, 'boolean', `status ${status}`);
    assert.equal(typeof json.message, 'string', `status ${status}`);
  }
});

test('IT-02 login: wrong email and wrong password give the same generic 401, no token in the body', { skip }, async () => {
  const wrongPass = await req('/auth/login', { method: 'POST', body: { email: 'passenger@rail.eg', password: 'WrongPass1!' } });
  const wrongUser = await req('/auth/login', { method: 'POST', body: { email: 'nobody@test.eg', password: 'WrongPass1!' } });
  assert.equal(wrongPass.status, 401);
  assert.equal(wrongUser.status, 401);
  assert.equal(wrongPass.json.message, wrongUser.json.message);

  const ok = await req('/auth/login', { method: 'POST', body: { email: 'passenger@rail.eg', password: 'Passenger123!' } });
  assert.equal(ok.json.token, undefined, 'JWT must only travel in the HttpOnly cookie (NFR-S02)');
  assert.equal(ok.json.data.password_hash, undefined);
});

test('IT-03 register: validates input, stores names, account unverified but usable (FR-01/FR-04)', { skip }, async () => {
  const email = `it-${Date.now()}@test.eg`;
  const body = {
    first_name: 'Integ', last_name: 'Tester', email, password: 'Test123!',
    phone: '+201000000009', birth_date: '2000-01-01', national_id: String(Date.now()).padStart(14, '9'),
  };
  const weak = await req('/auth/register', { method: 'POST', body: { ...body, password: 'weakpass' } });
  assert.equal(weak.status, 400);
  const missing = await req('/auth/register', { method: 'POST', body: { ...body, national_id: '' } });
  assert.equal(missing.status, 400);
  const shortId = await req('/auth/register', { method: 'POST', body: { ...body, national_id: '12345' } });
  assert.equal(shortId.status, 400);

  const reg = await req('/auth/register', { method: 'POST', body });
  assert.equal(reg.status, 201, JSON.stringify(reg.json));
  assert.equal(reg.json.data.full_name, 'Integ Tester');
  assert.equal(reg.json.data.role, 'passenger');
  assert.equal(reg.json.data.is_verified, false);

  const cookie = reg.setCookie.split(';')[0];
  const wrongOtp = await req('/auth/verify-otp', { method: 'POST', cookie, body: { code: '000000' } });
  assert.equal(wrongOtp.status, 400, 'a wrong OTP is a 400, not a 401 (FR-04)');

  const deleted = await req('/auth/delete-account', { method: 'DELETE', cookie });
  assert.equal(deleted.status, 200);
});

test('IT-04 search: guests are rejected, filters are optional, only future journeys (FR-07)', { skip }, async () => {
  assert.equal((await req('/journeys/search?from=Cairo&to=Alexandria')).status, 401);

  const all = await req('/journeys/search', { cookie: passengerCookie });
  assert.equal(all.status, 200);
  assert.ok(all.json.data.every(j => new Date(j.departure_date_time) > new Date()));

  const { status, json } = await req('/journeys/search?from=Cairo&to=Alexandria', { cookie: passengerCookie });
  assert.equal(status, 200);
  assert.ok(json.data.length > 0, 'expected seeded Cairo→Alexandria journeys');
  assert.ok(json.data.every(j => j.origin_city === 'Cairo' && j.destination_city === 'Alexandria'));
  journey = json.data[0];

  seats = (await req(`/journeys/${journey.journey_id}/seats`, { cookie: passengerCookie })).json.data
    .filter(s => s.status === 'available');
  assert.ok(seats.length >= 3, 'expected free seats on the test journey');
});

test('IT-05 booking: server price, client money fields ignored, double booking 409 (FR-09)', { skip }, async () => {
  const booked = await book(passengerCookie, seats[0], { total_amount: 1, payment_status: 'paid' });
  assert.equal(booked.status, 201, JSON.stringify(booked.json));
  const expected = Math.max(10, Number(journey.distance_km) * 0.5).toFixed(2);
  assert.equal(Number(booked.json.data.total_amount).toFixed(2), expected);
  assert.equal(booked.json.data.payment_status, 'paid');

  const again = await book(adminCookie, seats[0]);
  assert.equal(again.status, 409, JSON.stringify(again.json));

  const cash = await book(passengerCookie, seats[1], { payment_method: 'cash' });
  assert.equal(cash.status, 201);
  assert.equal(cash.json.data.payment_status, 'pending', 'cash stays pending (FR-09)');

  for (const b of [booked, cash])
    assert.equal((await req(`/bookings/${b.json.data.booking_id}/cancel`, { method: 'PUT', cookie: passengerCookie })).status, 200);
});

test('IT-06 booking: rejects seats from another train and missing passenger details', { skip }, async () => {
  const otherTrain = await req('/journeys', { cookie: passengerCookie });
  const foreign = otherTrain.json.data.find(j => j.train_id !== journey.train_id);
  const foreignSeat = (await req(`/journeys/${foreign.journey_id}/seats`, { cookie: passengerCookie })).json.data[0];
  assert.equal((await book(passengerCookie, foreignSeat)).status, 400);

  const noName = await req('/bookings', {
    method: 'POST', cookie: passengerCookie,
    body: { journey_id: journey.journey_id, seats: [{ seat_id: seats[2].seat_id }], payment_method: 'wallet', payment_transaction_id: 'T' },
  });
  assert.equal(noName.status, 400);
});

test('IT-07 cancel: cancelled booking stays in history after its seat is re-booked (FR-10/FR-11)', { skip }, async () => {
  const first = await book(passengerCookie, seats[2]);
  const firstId = first.json.data.booking_id;
  assert.equal((await req(`/bookings/${firstId}/cancel`, { method: 'PUT', cookie: passengerCookie })).status, 200);
  assert.equal((await req(`/bookings/${firstId}/cancel`, { method: 'PUT', cookie: passengerCookie })).status, 400);

  const rebooked = await book(adminCookie, seats[2]);
  assert.equal(rebooked.status, 201, 'a cancelled seat is free again');

  const history = await req('/bookings/history/user', { cookie: passengerCookie });
  const old = history.json.data.find(b => b.booking_id === firstId);
  assert.ok(old, 'the cancelled booking must still be in the passenger history');
  assert.equal(old.status, 'cancelled');
  assert.equal((await req(`/bookings/${firstId}`, { cookie: passengerCookie })).status, 200, 'its ticket is still viewable');

  await req(`/bookings/${rebooked.json.data.booking_id}/cancel`, { method: 'PUT', cookie: adminCookie });
});

test('IT-08 ownership: a passenger cannot view or cancel someone else\'s booking', { skip }, async () => {
  const adminBooking = await book(adminCookie, seats[3] ?? seats[0]);
  const id = adminBooking.json.data.booking_id;
  assert.equal((await req(`/bookings/${id}`, { cookie: passengerCookie })).status, 404);
  assert.equal((await req(`/bookings/${id}/cancel`, { method: 'PUT', cookie: passengerCookie })).status, 404);
  assert.equal((await req(`/bookings/${id}`, { cookie: superCookie })).status, 200, 'admins can view any ticket (FR-12)');
  assert.equal((await req(`/bookings/${id}/cancel`, { method: 'PUT', cookie: superCookie })).status, 200, 'admins can cancel any booking (FR-11)');
});

test('IT-09 rbac: passengers blocked from admin APIs; journey delete is Super-Admin only (FR-17/FR-20)', { skip }, async () => {
  assert.equal((await req('/users', { cookie: passengerCookie })).status, 403);
  assert.equal((await req('/bookings/history', { cookie: passengerCookie })).status, 403);
  assert.equal((await req('/tickets', { method: 'POST', cookie: passengerCookie, body: {} })).status, 404,
    'tickets are only created through a paid booking');

  // Far beyond the seeded timetable, so the train is free then.
  const dep = new Date(Date.now() + 400 * 86_400_000);
  const arr = new Date(dep.getTime() + 3 * 3_600_000);
  const past = await req('/journeys', {
    method: 'POST', cookie: adminCookie,
    body: { train_id: journey.train_id, route_id: 1, departure_date_time: new Date(Date.now() - 3_600_000), arrival_date_time: arr },
  });
  assert.equal(past.status, 400, 'departure must be in the future');

  const created = await req('/journeys', {
    method: 'POST', cookie: adminCookie,
    body: { train_id: journey.train_id, route_id: 1, departure_date_time: dep, arrival_date_time: arr },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const journeyId = created.json.data.journey_id;

  const overlap = await req('/journeys', {
    method: 'POST', cookie: adminCookie,
    body: { train_id: journey.train_id, route_id: 1, departure_date_time: new Date(dep.getTime() + 3_600_000), arrival_date_time: new Date(arr.getTime() + 3_600_000) },
  });
  assert.equal(overlap.status, 409, 'a train cannot run two journeys at once');

  assert.equal((await req(`/journeys/${journeyId}`, { method: 'PUT', cookie: adminCookie, body: { status: 'cancelled' } })).status, 403);
  const statusOnly = await req(`/journeys/${journeyId}`, { method: 'PUT', cookie: superCookie, body: { status: 'cancelled' } });
  assert.equal(statusOnly.status, 200, 'a status-only update keeps the schedule');
  assert.equal(statusOnly.json.data.status, 'cancelled');

  assert.equal((await req(`/journeys/${journeyId}`, { method: 'DELETE', cookie: adminCookie })).status, 403);
  assert.equal((await req(`/journeys/${journeyId}`, { method: 'DELETE', cookie: superCookie })).status, 200);
});
