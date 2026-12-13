// Security tests — run against a LIVE backend and seeded database, like the
// integration suite. Each case attacks one control from SECURITY.md / SRS §9.2
// and checks that the attack fails (OWASP Top 10 2021 category in brackets).
//
//   API_BASE_URL=http://localhost:5000/api [FRONTEND_URL=http://localhost:5173] \
//   JWT_ACCESS_SECRET=<the server's secret> npm run test:security
//
// Without API_BASE_URL every test is skipped. The rate-limit cases are in
// security-ratelimit.test.js because they use up the auth budget (NFR-S08).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

const BASE = process.env.API_BASE_URL;
const FRONTEND = process.env.FRONTEND_URL;
const SECRET = process.env.JWT_ACCESS_SECRET;
const skip = BASE ? false : 'Set API_BASE_URL (needs the seeded stack running)';
const stamp = Date.now();

let passenger, admin, superAdmin, attacker, victimBooking, victimTicket;

async function req(path, { method = 'GET', cookie, body, headers = {}, raw } = {}) {
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
        body: raw ?? (body ? JSON.stringify(body) : undefined),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text, headers: res.headers };
}

async function login(email, password) {
    const res = await fetch(`${BASE}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200, `login ${email}`);
    return res.headers.get('set-cookie').split(';')[0];
}

const identity = (n) => ({
    first_name: 'Sec', last_name: `Tester${n}`, email: `sec-${stamp}-${n}@test.eg`, password: 'SecTest123!',
    national_id: `4${String(stamp).slice(-11)}${n}0`.slice(0, 14), phone: '01000000000', birth_date: '1990-01-01',
    city: 'Cairo', street: 'Test',
});

// Text that must never reach a client.
const LEAKS = /\$2[aby]\$\d\d\$|password_hash|OTPCode|ResetCode|ER_[A-Z_]+|sqlMessage|SELECT .* FROM|at .*\.js:\d+/i;

before(async () => {
    if (!BASE) return;
    passenger = await login('passenger@rail.eg', 'Passenger123!');
    admin = await login('manager@rail.eg', 'Admin123!');
    superAdmin = await login('admin@rail.eg', 'Admin123!');

    const reg = await req('/auth/register', { method: 'POST', body: identity(1) });
    assert.equal(reg.status, 201, JSON.stringify(reg.json));
    attacker = reg.headers.get('set-cookie').split(';')[0];

    // The victim (seeded passenger) books one seat, so there is something to steal.
    const journeys = (await req('/journeys/search?from=Cairo&to=Alexandria', { cookie: passenger })).json.data;
    const journey = journeys.at(-1);
    const seat = (await req(`/journeys/${journey.journey_id}/seats`, { cookie: passenger })).json.data.find((s) => s.status === 'available');
    const booked = await req('/bookings', {
        method: 'POST', cookie: passenger,
        body: {
            journey_id: journey.journey_id, payment_method: 'credit_card', payment_transaction_id: `SEC-${stamp}`,
            seats: [{ seat_id: seat.seat_id, passenger_name: 'Victim', passenger_national_id: '29901011234567' }],
        },
    });
    assert.equal(booked.status, 201, JSON.stringify(booked.json));
    victimBooking = booked.json.data.booking_id;
    victimTicket = (await req(`/bookings/${victimBooking}`, { cookie: passenger })).json.data[0].ticket_id;
});

after(async () => {
    if (!BASE) return;
    if (victimBooking) await req(`/bookings/${victimBooking}/cancel`, { method: 'PUT', cookie: passenger });
    if (attacker) await req('/auth/delete-account', { method: 'DELETE', cookie: attacker });
});

// ── A03 Injection ───────────────────────────────────────────────────────────
test('ST-01 [A03] SQL injection in the login form does not log in', { skip }, async () => {
    for (const email of ["' OR '1'='1' -- ", "admin@rail.eg' -- ", "\" OR \"\"=\"", "admin@rail.eg'/*"]) {
        const res = await req('/auth/login', { method: 'POST', body: { email, password: "' OR '1'='1" } });
        assert.ok([400, 401].includes(res.status), `${email} → ${res.status}`);
        assert.doesNotMatch(res.text, LEAKS);
    }
});

test('ST-02 [A03] SQL injection in search filters returns no extra data and no error', { skip }, async () => {
    const payloads = ["Cairo' OR '1'='1", "Cairo' UNION SELECT password_hash FROM users -- ", "x'; DROP TABLE users; -- ", "Cairo\\' OR 1=1 #"];
    for (const p of payloads) {
        const res = await req(`/journeys/search?from=${encodeURIComponent(p)}`, { cookie: passenger });
        assert.equal(res.status, 200, p);
        assert.equal(res.json.data.length, 0, `${p} must match no city`);
        assert.doesNotMatch(res.text, LEAKS);
    }
    const date = await req(`/journeys/search?date=${encodeURIComponent("2026-12-14' OR '1'='1")}`, { cookie: passenger });
    assert.ok(date.status < 500 && (date.json.data?.length ?? 0) === 0, `date injection → ${date.status}`);
    // The users table is still there.
    assert.equal((await req('/users', { cookie: admin })).status, 200);
});

test('ST-03 [A03] SQL injection in URL ids is rejected without a server error', { skip }, async () => {
    // Before DEF-27 was fixed, "1 OR 1=1" was read by MySQL as 1 and returned record 1.
    for (const path of ['/journeys/1%20OR%201=1/seats', "/bookings/1'%20OR%20'1'='1", '/tickets/0%20UNION%20SELECT%201',
        '/stations/1;DROP%20TABLE%20station', '/journeys/1e3']) {
        const res = await req(path, { cookie: passenger });
        assert.equal(res.status, 400, `${path} → ${res.status}`);
        assert.doesNotMatch(res.text, LEAKS);
    }
});

test('ST-04 [A03] Stored script in a name is kept as plain text and served as JSON only', { skip }, async () => {
    const xss = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    const res = await req('/auth/profile', { method: 'PUT', cookie: attacker, body: { first_name: xss } });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.first_name, xss, 'stored verbatim; React escapes it when rendering');
    assert.match(res.headers.get('content-type'), /^application\/json/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', 'the browser may not sniff it as HTML');
});

// ── A07 Identification and authentication failures ──────────────────────────
test('ST-05 [A07] Every protected endpoint refuses a request without a session', { skip }, async () => {
    const protectedRoutes = [
        ['GET', '/auth/profile'], ['GET', '/journeys/search'], ['GET', '/journeys/1/seats'], ['POST', '/bookings'],
        ['GET', '/bookings/history/user'], ['PUT', '/bookings/1/cancel'], ['GET', '/tickets/1'], ['GET', '/users'],
        ['POST', '/trains'], ['DELETE', '/journeys/1'], ['PUT', '/auth/change-password'], ['DELETE', '/auth/delete-account'],
        ['POST', '/chat'],
    ];
    for (const [method, path] of protectedRoutes) {
        const res = await req(path, { method, body: method === 'GET' ? undefined : {} });
        assert.equal(res.status, 401, `${method} ${path}`);
    }
});

test('ST-06 [A07] Forged, tampered, "none"-algorithm and expired tokens are refused', { skip }, async () => {
    const real = passenger.split('=')[1];
    const [header, payload, signature] = real.split('.');
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());

    const tokens = {
        'wrong secret': jwt.sign({ ...claims, role: 'super_admin' }, 'not-the-server-secret'),
        // The value docker-compose.yml used to fall back to; it is public, so it must never be accepted (DEF-28).
        'public demo secret': jwt.sign({ ...claims, role: 'super_admin' }, 'change-me-in-production'),
        'role changed, old signature': `${header}.${b64({ ...claims, role: 'super_admin' })}.${signature}`,
        'alg none': `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, role: 'super_admin' })}.`,
        'garbage': 'abc.def.ghi',
    };
    if (SECRET) {
        tokens.expired = jwt.sign({ ...claims, exp: Math.floor(Date.now() / 1000) - 60 }, SECRET);
        tokens['HS512 instead of HS256'] = jwt.sign(claims, SECRET, { algorithm: 'HS512' });
        tokens['user that does not exist'] = jwt.sign({ user_id: 99999999, email: 'ghost@test.eg', role: 'super_admin' }, SECRET);
    }
    for (const [why, token] of Object.entries(tokens)) {
        const res = await req('/users', { cookie: `accessToken=${token}` });
        assert.equal(res.status, 401, why);
        const bearer = await req('/auth/profile', { headers: { Authorization: `Bearer ${token}` } });
        assert.equal(bearer.status, 401, `${why} (Bearer)`);
    }
});

test('ST-07 [A07] Session cookie is HttpOnly, SameSite=Strict and Secure; the token never appears in a body', { skip }, async () => {
    const res = await fetch(`${BASE}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'passenger@rail.eg', password: 'Passenger123!' }),
    });
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.match(cookie, /Secure/i, 'COOKIE_SECURE=true in the Docker stack');
    assert.match(cookie, /Max-Age=\d+/i, 'the session expires');
    const body = await res.text();
    assert.doesNotMatch(body, /eyJ[\w-]+\.[\w-]+\./, 'no JWT in the JSON body');
});

test('ST-08 [A07] Login and password reset do not reveal which e-mails exist', { skip }, async () => {
    const known = await req('/auth/forgot-password', { method: 'POST', body: { email: 'passenger@rail.eg' } });
    const unknown = await req('/auth/forgot-password', { method: 'POST', body: { email: `nobody-${stamp}@test.eg` } });
    assert.equal(known.status, unknown.status);
    assert.equal(known.json.message, unknown.json.message);
});

test('ST-09 [A07] One wrong OTP or reset code burns the code, so 6 digits cannot be brute-forced', { skip }, async () => {
    const { default: pool } = await import('../src/config/db.js');
    try {
        const me = (await req('/auth/profile', { cookie: attacker })).json.data;
        const [[otp]] = await pool.query('SELECT OTPCode FROM users WHERE user_id = ?', [me.user_id]);
        assert.ok(otp.OTPCode, 'registration issued a code');
        const wrong = otp.OTPCode === '000000' ? '111111' : '000000';
        assert.equal((await req('/auth/verify-otp', { method: 'POST', cookie: attacker, body: { code: wrong } })).status, 400);
        assert.equal((await req('/auth/verify-otp', { method: 'POST', cookie: attacker, body: { code: otp.OTPCode } })).status, 400,
            'the real code no longer works after a wrong guess');

        const email = identity(1).email;
        await req('/auth/forgot-password', { method: 'POST', body: { email } });
        const [[reset]] = await pool.query('SELECT ResetCode FROM users WHERE user_id = ?', [me.user_id]);
        const bad = reset.ResetCode === '000000' ? '111111' : '000000';
        const body = (code) => ({ email, code, new_password: 'Hacked123!x' });
        assert.equal((await req('/auth/reset-password', { method: 'POST', body: body(bad) })).status, 400);
        assert.equal((await req('/auth/reset-password', { method: 'POST', body: body(reset.ResetCode) })).status, 400,
            'the real reset code no longer works after a wrong guess');
    } finally {
        await pool.end();
    }
});

test('ST-10 [A07] Weak passwords are refused on register and on change password (NFR-S06)', { skip }, async () => {
    // Register is rate-limited (20 an hour), so one weak password is tried there and the rest on change-password.
    assert.equal((await req('/auth/register', { method: 'POST', body: { ...identity(2), password: 'Password1' } })).status, 400);
    for (const weak of ['password', 'Password1', 'short1!', '12345678']) {
        assert.equal((await req('/auth/change-password', {
            method: 'PUT', cookie: attacker, body: { current_password: 'SecTest123!', new_password: weak },
        })).status, 400, weak);
    }
});

// ── A01 Broken access control ───────────────────────────────────────────────
test('ST-11 [A01] A passenger cannot read or cancel another passenger\'s booking or ticket (IDOR)', { skip }, async () => {
    const before = (await req(`/bookings/${victimBooking}`, { cookie: passenger })).json.data[0].status;
    assert.equal((await req(`/bookings/${victimBooking}`, { cookie: attacker })).status, 404);
    assert.equal((await req(`/tickets/${victimTicket}`, { cookie: attacker })).status, 404);
    assert.equal((await req(`/bookings/${victimBooking}/cancel`, { method: 'PUT', cookie: attacker })).status, 404);
    const mine = (await req('/bookings/history/user', { cookie: attacker })).json.data;
    assert.equal(mine.length, 0, 'history holds only your own bookings');
    // The victim's booking is untouched.
    assert.equal((await req(`/bookings/${victimBooking}`, { cookie: passenger })).json.data[0].status, before);
    assert.notEqual(before, 'cancelled');
});

test('ST-12 [A01] A passenger is refused every administration action (decision table of role × action)', { skip }, async () => {
    const adminActions = [
        ['GET', '/users'], ['GET', '/users/1'], ['DELETE', '/users/1'], ['GET', '/bookings/history'],
        ['PUT', `/bookings/${victimBooking}`], ['DELETE', `/bookings/${victimBooking}`], ['GET', '/tickets'],
        ['PUT', `/tickets/${victimTicket}`], ['POST', '/trains'], ['PUT', '/trains/1'], ['POST', '/stations'],
        ['DELETE', '/stations/1'], ['POST', '/routes'], ['POST', '/carriages'], ['POST', '/journeys'],
        ['PUT', '/journeys/1'], ['GET', '/journeys/reports'], ['GET', '/seats'],
    ];
    for (const [method, path] of adminActions) {
        const res = await req(path, { method, cookie: attacker, body: method === 'GET' ? undefined : { status: 'cancelled' } });
        assert.equal(res.status, 403, `${method} ${path}`);
    }
});

test('ST-13 [A01] An admin cannot do Super-Admin actions or delete another admin', { skip }, async () => {
    for (const [method, path] of [['DELETE', '/journeys/1'], ['PUT', '/journeys/1'], ['DELETE', '/trains/1']])
        assert.equal((await req(path, { method, cookie: admin, body: { status: 'scheduled' } })).status, 403, `${method} ${path}`);
    assert.equal((await req('/users/1', { method: 'DELETE', cookie: admin })).status, 403, 'admin deleting the super admin');
    const me = (await req('/auth/profile', { cookie: superAdmin })).json.data;
    assert.equal((await req(`/users/${me.user_id}`, { method: 'DELETE', cookie: superAdmin })).status, 400, 'no self-delete here');
});

test('ST-14 [A01] Mass assignment: registration and profile updates cannot set role, e-mail, verification or hash', { skip }, async () => {
    const reg = await req('/auth/register', {
        method: 'POST', body: { ...identity(3), role: 'super_admin', is_verified: true, user_id: 1 },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.data.role, 'passenger');
    assert.equal(reg.json.data.is_verified, false);
    assert.notEqual(reg.json.data.user_id, 1);
    const extra = reg.headers.get('set-cookie').split(';')[0];
    await req('/auth/delete-account', { method: 'DELETE', cookie: extra });

    const res = await req('/auth/profile', {
        method: 'PUT', cookie: attacker,
        body: { role: 'super_admin', email: 'admin@rail.eg', is_verified: 1, password_hash: 'x', user_id: 1 },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.role, 'passenger');
    assert.equal(res.json.data.email, identity(1).email);
    assert.equal(res.json.data.is_verified, false);
    assert.equal((await req('/users', { cookie: attacker })).status, 403, 'still no admin rights');
});

// ── A04 Insecure design: business rules the client could bypass ─────────────
test('ST-15 [A04] Price and payment status sent by the client are ignored (NFR-S05)', { skip }, async () => {
    const journeys = (await req('/journeys/search?from=Cairo&to=Alexandria', { cookie: attacker })).json.data;
    const journey = journeys.at(-2);
    const seat = (await req(`/journeys/${journey.journey_id}/seats`, { cookie: attacker })).json.data.find((s) => s.status === 'available');
    const res = await req('/bookings', {
        method: 'POST', cookie: attacker,
        body: {
            journey_id: journey.journey_id, payment_method: 'cash', payment_transaction_id: `SEC-P-${stamp}`,
            total_amount: 0.01, price_per_seat: 0, payment_status: 'paid', status: 'confirmed', user_id: 1,
            seats: [{ seat_id: seat.seat_id, passenger_name: 'Cheap', passenger_national_id: '29901011234567', price_paid: 0 }],
        },
    });
    assert.equal(res.status, 201);
    assert.ok(Number(res.json.data.total_amount) >= 10, 'server price (minimum fare 10 EGP)');
    assert.equal(res.json.data.payment_status, 'pending', 'cash stays pending whatever the client says');
    assert.equal((await req(`/bookings/${res.json.data.booking_id}`, { cookie: attacker })).status, 200, 'booked for the attacker, not user 1');
    await req(`/bookings/${res.json.data.booking_id}/cancel`, { method: 'PUT', cookie: attacker });
});

// ── A05 Security misconfiguration ───────────────────────────────────────────
test('ST-16 [A05] API responses carry the security headers (NFR-S09) and no framework banner', { skip }, async () => {
    const res = await req('/stations');
    const h = res.headers;
    assert.match(h.get('content-security-policy') ?? '', /default-src 'self'/);
    assert.equal(h.get('x-content-type-options'), 'nosniff');
    assert.ok(h.get('x-frame-options') || /frame-ancestors 'none'|frame-ancestors 'self'/.test(h.get('content-security-policy')));
    assert.match(h.get('strict-transport-security') ?? '', /max-age=\d+/);
    assert.equal(h.get('x-powered-by'), null, 'no "Express" banner');
    assert.ok(h.get('referrer-policy'));
});

test('ST-17 [A05] The web front end sends CSP, anti-framing and nosniff headers', { skip: skip || (!FRONTEND && 'Set FRONTEND_URL') }, async () => {
    const res = await fetch(`${FRONTEND}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
    assert.match(res.headers.get('content-security-policy') ?? '', /script-src|default-src 'self'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('ST-18 [A05] CORS allows only the configured front-end origin', { skip }, async () => {
    const evil = await req('/stations', { headers: { Origin: 'https://evil.example' } });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
    const good = await req('/stations', { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(good.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(good.headers.get('access-control-allow-credentials'), 'true');
});

test('ST-19 [A05] Bad input never exposes stack traces or SQL (NFR-S07)', { skip }, async () => {
    const cases = [
        await req('/auth/login', { method: 'POST', raw: '{"email": "a", ' }),                       // malformed JSON
        await req('/auth/login', { method: 'POST', raw: JSON.stringify({ email: 'a'.repeat(200_000) }) }), // > 100 kB
        await req('/bookings', { method: 'POST', cookie: attacker, body: { journey_id: { $gt: 0 }, seats: 'x' } }),
        await req('/journeys/search?from[]=a&from[]=b', { cookie: attacker }),
        await req('/auth/profile', { method: 'PUT', cookie: attacker, body: { first_name: { nested: true } } }),
        await req(`/journeys/${'9'.repeat(40)}/seats`, { cookie: attacker }),
    ];
    for (const res of cases) {
        assert.ok(res.status >= 400 || res.status === 200, `status ${res.status}`);
        assert.doesNotMatch(res.text, LEAKS, res.text.slice(0, 200));
        assert.equal(typeof res.json?.success, 'boolean', `JSON envelope (status ${res.status})`);
    }
    assert.equal(cases[1].status, 413, 'body size is capped');
    assert.equal(cases[4].status, 400, 'an object is not accepted as a name (DEF-26)');
});

// ── A02 Cryptographic failures / sensitive data exposure ────────────────────
test('ST-20 [A02] No endpoint returns password hashes or one-time codes (NFR-S01)', { skip }, async () => {
    const responses = [
        await req('/users', { cookie: admin }),
        await req('/users/3', { cookie: admin }),
        await req('/auth/profile', { cookie: passenger }),
        await req('/auth/is-authenticated', { cookie: passenger }),
        await req('/bookings/history', { cookie: admin }),
        await req('/tickets/bookings', { cookie: admin }),
    ];
    for (const res of responses) {
        assert.equal(res.status, 200);
        assert.doesNotMatch(res.text, /password_hash|\$2[aby]\$|OTPCode|ResetCode/);
    }
});

test('ST-21 [A07] A deleted account\'s session stops working at once', { skip }, async () => {
    const reg = await req('/auth/register', { method: 'POST', body: identity(4) });
    const cookie = reg.headers.get('set-cookie').split(';')[0];
    assert.equal((await req('/auth/profile', { cookie })).status, 200);
    assert.equal((await req('/auth/delete-account', { method: 'DELETE', cookie })).status, 200);
    assert.equal((await req('/auth/profile', { cookie })).status, 401, 'the still-unexpired token is refused');
});

test('ST-22 [A07] Guessing the current password on change password is stopped after 10 tries (DEF-29)', { skip }, async () => {
    const statuses = [];
    for (let i = 0; i < 12; i += 1) {
        statuses.push((await req('/auth/change-password', {
            method: 'PUT', cookie: attacker, body: { current_password: `Guess${i}!aA1`, new_password: 'NewPass123!' },
        })).status);
    }
    // ST-10 already used 4 of this user's 10 tries.
    assert.ok(statuses.includes(429), statuses.join(','));
    assert.ok(statuses.slice(statuses.indexOf(429)).every((s) => s === 429), statuses.join(','));
    assert.ok(statuses.slice(0, statuses.indexOf(429)).every((s) => s === 400 || s === 401), statuses.join(','));
});
