// API integration tests — run against a LIVE backend + seeded DB.
//   API_BASE_URL=http://localhost:5000/api npm run test:integration
// Without API_BASE_URL every test is skipped (unit runs stay green).
// Seed accounts come from docker/seed.sql. Tests clean up after themselves
// (cancel bookings, delete the test journey); a booked test seat stays
// cancelled, which frees it again.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_BASE_URL;
const skip = BASE ? false : 'Set API_BASE_URL=http://localhost:5000/api (needs seeded DB running)'; // NOTE: `!BASE || 'msg'` would ALWAYS be truthy — see sweep fix

let passengerToken, adminToken, superToken;
let testJourneyId, testSeatId, testDistance, testBookingId;

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Cookie: `token=${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, json };
}

async function login(email, password) {
  const { status, json } = await req('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(status, 200, `login ${email} failed: ${JSON.stringify(json)}`);
  assert.ok(json.token, 'login must return a token');
  return json.token;
}

before(async () => {
  if (!BASE) return;
  passengerToken = await login('passenger@rail.eg', 'Passenger123!');
  adminToken = await login('manager@rail.eg', 'Admin123!');
  superToken = await login('admin@rail.eg', 'Admin123!');
});

test('login: wrong email and wrong password give the same generic 401 (no enumeration)', { skip }, async () => {
  const wrongPass = await req('/auth/login', { method: 'POST', body: { email: 'passenger@rail.eg', password: 'WrongPass1!' } });
  const wrongUser = await req('/auth/login', { method: 'POST', body: { email: 'nobody@test.eg', password: 'WrongPass1!' } });
  assert.equal(wrongPass.status, 401);
  assert.equal(wrongUser.status, 401);
  assert.equal(wrongPass.json.message, wrongUser.json.message);
});

test('register: names stored, account unverified but login allowed (PDF FR-01/FR-04)', { skip }, async () => {
  const email = `it-${Date.now()}@test.eg`;
  const reg = await req('/auth/register', {
    method: 'POST',
    body: {
      first_name: 'Integ', last_name: 'Tester', email, password: 'Test123!',
      phone: '+201000000009', birth_date: '2000-01-01', national_id: `IT-${Date.now()}`,
      city: 'Cairo', street: 'Test St', building: '1',
    },
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.json));
  assert.equal(reg.json.user.full_name, 'Integ Tester');
  const loginRes = await req('/auth/login', { method: 'POST', body: { email, password: 'Test123!' } });
  assert.equal(loginRes.status, 200, 'unverified user must be able to log in');
});

test('search: guests are rejected, passengers can search future journeys (FR-07)', { skip }, async () => {
  const guest = await req('/trains/search?from=Cairo&to=Alexandria');
  assert.equal(guest.status, 401);

  const { status, json } = await req('/trains/search?from=Cairo&to=Alexandria', { token: passengerToken });
  assert.equal(status, 200);
  assert.ok(Array.isArray(json.data) && json.data.length > 0, 'expected seeded Cairo→Alexandria journeys');
  testJourneyId = json.data[0].journey_id;
  testDistance = Number(json.data[0].distance_km);
  assert.ok(testJourneyId && testDistance > 0);
});

test('booking: server calculates price and ignores client money fields (FR-09)', { skip }, async () => {
  const seats = await req(`/journeys/${testJourneyId}/seats`, { token: passengerToken });
  assert.equal(seats.status, 200);
  const seat = seats.json.data.find(s => s.status === 'available' && s.seat_number === '1A') || seats.json.data.find(s => s.status === 'available');
  assert.ok(seat, 'expected an available seat');
  testSeatId = seat.seat_id;

  const booked = await req('/bookings', {
    method: 'POST',
    token: passengerToken,
    body: {
      journey_id: testJourneyId,
      seats: [{ seat_id: testSeatId, passenger_name: 'Integ Tester', passenger_national_id: `IT-${Date.now()}` }],
      payment_method: 'credit_card',
      total_amount: 1,          // fake client price — must be ignored
      payment_status: 'paid',   // fake client status — server decides
      payment_transaction_id: `TXN-IT-${Date.now()}`,
    },
  });
  assert.equal(booked.status, 201, JSON.stringify(booked.json));
  testBookingId = booked.json.booking_id;
  const expected = Math.max(10, testDistance * 0.5).toFixed(2);
  assert.equal(Number(booked.json.booking[0].total_amount).toFixed(2), expected);
  assert.equal(booked.json.booking[0].payment_status, 'paid'); // credit_card → paid (FR-09)
});

test('booking: same seat on same journey cannot be booked twice (409)', { skip }, async () => {
  const again = await req('/bookings', {
    method: 'POST',
    token: adminToken,
    body: {
      journey_id: testJourneyId,
      seats: [{ seat_id: testSeatId, passenger_name: 'Second Tester', passenger_national_id: `IT2-${Date.now()}` }],
      payment_method: 'wallet',
      payment_transaction_id: `TXN-IT2-${Date.now()}`,
    },
  });
  assert.equal(again.status, 409, JSON.stringify(again.json));
});

test('history + cancel: booking shows in history, cancel frees it, second cancel rejected', { skip }, async () => {
  const history = await req('/bookings/history/user', { token: passengerToken });
  assert.equal(history.status, 200);
  assert.ok(history.json.bookingHistory.some(b => b.booking_id === testBookingId), 'booking must appear in history');

  const cash = await req('/bookings', {
    method: 'POST', token: passengerToken,
    body: {
      journey_id: testJourneyId,
      seats: [{ seat_id: testSeatId + 1, passenger_name: 'Cash Tester', passenger_national_id: `IT3-${Date.now()}` }],
      payment_method: 'cash', payment_transaction_id: `TXN-IT3-${Date.now()}`,
    },
  });
  // seat+1 may already be taken by seed data in a reused DB — only assert when created.
  if (cash.status === 201) {
    assert.equal(cash.json.booking[0].payment_status, 'pending', 'cash bookings stay pending (FR-09)');
    await req(`/bookings/${cash.json.booking_id}/cancel`, { method: 'PUT', token: passengerToken });
  }

  const cancelled = await req(`/bookings/${testBookingId}/cancel`, { method: 'PUT', token: passengerToken });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
  const twice = await req(`/bookings/${testBookingId}/cancel`, { method: 'PUT', token: passengerToken });
  assert.equal(twice.status, 400, 'second cancel must be rejected as already cancelled');
});

test('rbac: passenger cannot list users (403); journey delete is Super-Admin only (FR-17/FR-20)', { skip }, async () => {
  const users = await req('/users', { token: passengerToken });
  assert.equal(users.status, 403);

  const dep = new Date(Date.now() + 86400000);
  const arr = new Date(Date.now() + 86400000 + 3 * 3600000);
  const fmt = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
  const created = await req('/journeys', {
    method: 'POST', token: adminToken,
    body: { train_id: 1, route_id: 1, departure_date_time: fmt(dep), arrival_date_time: fmt(arr), status: 'scheduled' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const journeyId = created.json.journey_id;

  const asAdmin = await req(`/journeys/${journeyId}`, { method: 'DELETE', token: adminToken });
  assert.equal(asAdmin.status, 403, 'plain admin must not delete journeys');
  const asSuper = await req(`/journeys/${journeyId}`, { method: 'DELETE', token: superToken });
  assert.equal(asSuper.status, 200, JSON.stringify(asSuper.json));
});
