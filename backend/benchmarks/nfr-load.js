// Load test for the performance requirements NFR-P01, NFR-P02 and NFR-P04.
// (NFR-P03 is measured in the browser: e2e/tests/performance.spec.js.)
//
//   docker compose up -d --build        # the app with its seeded database
//   cd backend && npm run load          # API_BASE_URL defaults to http://localhost:5000/api
//
// The script builds its own fixture through the admin API: a train with one
// 500-seat carriage (the NFR-P01 limit) and a journey on it 90 days ahead, plus
// ten passenger accounts (one per concurrent booking session). Everything is
// deleted at the end. Results: docs/testing/evidence/performance/nfr-results.{json,md}
//
// Note: the ten registrations count towards the auth rate limit (20 per hour
// per IP, NFR-S08); restart the backend between runs if you need more.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const BASE = process.env.API_BASE_URL || 'http://localhost:5000/api';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/testing/evidence/performance');
const SESSIONS = 10;        // NFR-P04
const SEATS = 500;          // NFR-P01
const stamp = Date.now();

// ── HTTP helpers ────────────────────────────────────────────────────────────
async function call(pathname, { method = 'GET', cookie, body } = {}) {
    const started = performance.now();
    const res = await fetch(`${BASE}${pathname}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    const ms = performance.now() - started;
    return { status: res.status, json, ms, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

async function must(pathname, options, expected = [200, 201]) {
    const res = await call(pathname, options);
    if (!expected.includes(res.status))
        throw new Error(`${options?.method ?? 'GET'} ${pathname} → ${res.status} ${JSON.stringify(res.json)}`);
    return res;
}

const percentile = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};
const stats = (values) => ({
    n: values.length,
    median: +percentile(values, 50).toFixed(1),
    p95: +percentile(values, 95).toFixed(1),
    max: +Math.max(...values).toFixed(1),
});

// ── Fixture ─────────────────────────────────────────────────────────────────
async function setUp() {
    const admin = (await must('/auth/login', { method: 'POST', body: { email: 'admin@rail.eg', password: 'Admin123!' } })).cookie;
    const train = (await must('/trains', {
        method: 'POST', cookie: admin,
        body: { train_number: `LOAD-${stamp}`, type: 'express', driver_name: 'Load Test' },
    })).json.data;
    const carriage = (await must('/carriages', {
        method: 'POST', cookie: admin,
        body: { train_id: train.train_id, carriage_number: 1, class: 'economy', capacity: SEATS },
    })).json.data;
    const route = (await must('/routes', { cookie: admin })).json.data[0];
    const day = new Date(stamp + 90 * 86_400_000).toISOString().slice(0, 10);
    const journey = (await must('/journeys', {
        method: 'POST', cookie: admin,
        body: { train_id: train.train_id, route_id: route.route_id, departure_date_time: `${day} 04:00:00`, arrival_date_time: `${day} 07:00:00` },
    })).json.data;

    const users = [];
    for (let i = 0; i < SESSIONS; i += 1) {
        const id = `${stamp}`.slice(-11) + String(i).padStart(2, '0');
        const res = await must('/auth/register', {
            method: 'POST',
            body: {
                first_name: 'Load', last_name: `User${i}`, email: `load-${stamp}-${i}@test.eg`,
                password: 'LoadTest123!', national_id: `3${id}`.slice(0, 14).padEnd(14, '0'),
                phone: '01000000000', birth_date: '1995-01-01', city: 'Cairo', street: 'Test',
            },
        });
        users.push(res.cookie);
    }
    return { admin, train, carriage, journey, users };
}

async function tearDown({ admin, train, carriage, journey, users }) {
    for (const cookie of users) await call('/auth/delete-account', { method: 'DELETE', cookie }); // bookings go with them
    await call(`/journeys/${journey.journey_id}`, { method: 'DELETE', cookie: admin });
    await call(`/carriages/${carriage.carriage_id ?? carriage.id}`, { method: 'DELETE', cookie: admin });
    await call(`/trains/${train.train_id}`, { method: 'DELETE', cookie: admin });
}

// ── Measurements ────────────────────────────────────────────────────────────
const bookingBody = (journeyId, seatIds) => ({
    journey_id: journeyId,
    seats: seatIds.map((seat_id) => ({ seat_id, passenger_name: 'Load Test', passenger_national_id: '29901011234567' })),
    payment_method: 'credit_card',
    payment_transaction_id: `LOAD-${stamp}-${seatIds[0]}`,
});

async function run() {
    const fx = await setUp();
    const results = { requirements: {} };
    try {
        const jid = fx.journey.journey_id;
        const seatList = (await must(`/journeys/${jid}/seats`, { cookie: fx.users[0] })).json.data;
        if (seatList.length !== SEATS) throw new Error(`expected ${SEATS} seats, got ${seatList.length}`);
        const free = seatList.map((s) => s.seat_id);
        const take = (n) => free.splice(0, n);

        // NFR-P01: seat availability for a 500-seat journey, alone and under 10 sessions.
        for (let i = 0; i < 3; i += 1) await call(`/journeys/${jid}/seats`, { cookie: fx.users[0] }); // warm-up
        const seqSeats = [];
        for (let i = 0; i < 30; i += 1) seqSeats.push((await must(`/journeys/${jid}/seats`, { cookie: fx.users[0] })).ms);
        const concSeats = [];
        for (let round = 0; round < 10; round += 1) {
            const batch = await Promise.all(fx.users.map((cookie) => must(`/journeys/${jid}/seats`, { cookie })));
            concSeats.push(...batch.map((r) => r.ms));
        }
        results.requirements['NFR-P01'] = {
            requirement: 'Seat availability API responds within 2 s for a journey with up to 500 seats',
            seats: SEATS,
            sequential: stats(seqSeats),
            concurrent10: stats(concSeats),
            limitMs: 2000,
            pass: Math.max(...seqSeats, ...concSeats) < 2000,
        };

        // NFR-P02: booking creation (1 seat and the 10-seat maximum), one session at a time.
        const oneSeat = [];
        for (let i = 0; i < 30; i += 1)
            oneSeat.push((await must('/bookings', { method: 'POST', cookie: fx.users[0], body: bookingBody(jid, take(1)) })).ms);
        const tenSeats = [];
        for (let i = 0; i < 5; i += 1)
            tenSeats.push((await must('/bookings', { method: 'POST', cookie: fx.users[1], body: bookingBody(jid, take(10)) })).ms);
        results.requirements['NFR-P02'] = {
            requirement: 'Booking creation transaction completes within 3 s under normal load',
            oneSeat: stats(oneSeat),
            tenSeats: stats(tenSeats),
            limitMs: 3000,
            pass: Math.max(...oneSeat, ...tenSeats) < 3000,
        };

        // NFR-P04 (a): 10 sessions book different seats at the same moment, 10 rounds.
        const parallel = [];
        const parallelStatus = {};
        for (let round = 0; round < 10; round += 1) {
            const batch = await Promise.all(fx.users.map((cookie) =>
                call('/bookings', { method: 'POST', cookie, body: bookingBody(jid, take(1)) })));
            for (const r of batch) {
                parallel.push(r.ms);
                parallelStatus[r.status] = (parallelStatus[r.status] ?? 0) + 1;
            }
        }
        // NFR-P04 (b): 10 sessions race for the same seat, 10 rounds: exactly one wins.
        const race = { rounds: 10, oneWinnerEveryRound: true, status: {} };
        for (let round = 0; round < race.rounds; round += 1) {
            const [seat] = take(1);
            const batch = await Promise.all(fx.users.map((cookie) =>
                call('/bookings', { method: 'POST', cookie, body: bookingBody(jid, [seat]) })));
            const winners = batch.filter((r) => r.status === 201).length;
            if (winners !== 1) race.oneWinnerEveryRound = false;
            for (const r of batch) race.status[r.status] = (race.status[r.status] ?? 0) + 1;
        }
        const serverErrors = Object.entries({ ...parallelStatus })
            .concat(Object.entries(race.status))
            .filter(([s]) => Number(s) >= 500)
            .reduce((n, [, c]) => n + c, 0);
        const baseline = stats(oneSeat);
        const loaded = stats(parallel);
        results.requirements['NFR-P04'] = {
            requirement: 'At least 10 concurrent booking sessions without response degradation or deadlocks',
            sessions: SESSIONS,
            parallelDistinctSeats: { ...loaded, status: parallelStatus },
            sameSeatRace: race,
            p95SlowdownVsOneSession: +(loaded.p95 / baseline.p95).toFixed(2),
            serverErrors,
            criteria: 'all distinct-seat bookings 201; every race has exactly one 201 and the rest 409; no 5xx (deadlock); p95 under load stays within the NFR-P02 limit (3 s)',
            pass: parallelStatus[201] === SESSIONS * 10 && race.oneWinnerEveryRound && serverErrors === 0 && loaded.p95 < 3000,
        };
    } finally {
        await tearDown(fx);
    }

    results.environment = {
        date: new Date().toISOString(),
        api: BASE,
        node: process.version,
        cpu: os.cpus()[0]?.model,
        cores: os.cpus().length,
        note: 'Docker stack (backend + MySQL 8) on one machine; client and server share it',
    };
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'nfr-results.json'), `${JSON.stringify(results, null, 2)}\n`);
    fs.writeFileSync(path.join(OUT, 'nfr-results.md'), toMarkdown(results));
    console.log(toMarkdown(results));
    if (!Object.values(results.requirements).every((r) => r.pass)) process.exitCode = 1;
}

function toMarkdown({ requirements: r, environment: env }) {
    const row = (id, what, s, limit) => `| ${id} | ${what} | ${s.n} | ${s.median} | ${s.p95} | ${s.max} | < ${limit} | ${s.max < limit ? 'Pass' : 'Fail'} |`;
    return [
        '# Performance test results (NFR-P01, P02, P04)',
        '',
        `Run ${env.date} against \`${env.api}\` — ${env.cpu} (${env.cores} threads), Node ${env.node}. ${env.note}.`,
        '',
        '| Req. | Measurement | Requests | Median (ms) | p95 (ms) | Max (ms) | Limit (ms) | Result |',
        '|---|---|---|---|---|---|---|---|',
        row('NFR-P01', `Seat availability, ${r['NFR-P01'].seats} seats, 1 session`, r['NFR-P01'].sequential, 2000),
        row('NFR-P01', `Seat availability, ${r['NFR-P01'].seats} seats, 10 sessions at once`, r['NFR-P01'].concurrent10, 2000),
        row('NFR-P02', 'Create booking, 1 seat', r['NFR-P02'].oneSeat, 3000),
        row('NFR-P02', 'Create booking, 10 seats (maximum)', r['NFR-P02'].tenSeats, 3000),
        row('NFR-P04', '10 sessions booking different seats at once', r['NFR-P04'].parallelDistinctSeats, 3000),
        '',
        `**NFR-P04 details.** Distinct seats: ${JSON.stringify(r['NFR-P04'].parallelDistinctSeats.status)} (status → count). ` +
        `Same-seat race, ${r['NFR-P04'].sameSeatRace.rounds} rounds of 10: ${JSON.stringify(r['NFR-P04'].sameSeatRace.status)}; ` +
        `exactly one winner every round: ${r['NFR-P04'].sameSeatRace.oneWinnerEveryRound ? 'yes' : 'no'}. ` +
        `Server errors (5xx / deadlocks): ${r['NFR-P04'].serverErrors}. ` +
        `p95 under 10 sessions is ${r['NFR-P04'].p95SlowdownVsOneSession}× the one-session p95. Result: **${r['NFR-P04'].pass ? 'Pass' : 'Fail'}**.`,
        '',
    ].join('\n');
}

run().catch((err) => { console.error(err); process.exitCode = 1; });
