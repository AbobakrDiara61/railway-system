// Unit tests: one-time codes (OTP FR-04, password reset FR-21), session cookie
// (FR-02, NFR-S02), public user view (NFR-S01) and role checks (FR-20, NFR-S04).
// [EP] equivalence partitioning, [BVA] boundary value analysis, [DT] decision table.
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.JWT_ACCESS_SECRET ||= 'unit-test-secret';
const { startSession, endSession, toPublicUser, AUTH_COOKIE } = await import('../src/utils/auth.js');
const { generateCode, issueCode, sameCode, isUnexpiredMatch } = await import('../src/utils/codes.js');
const { authorizeRoles, adminOnly, superAdminOnly } = await import('../src/middlewares/roleMiddleware.js');
const { OTP_TTL_MS, PASSWORD_RESET_TTL_MS } = await import('../src/config/constants.js');

const NOW = Date.UTC(2026, 11, 13, 10, 0, 0);

test('UT-AUTH-01 [BVA] generated codes are always 6 digits in 100000–999999', () => {
    for (let i = 0; i < 2000; i += 1) {
        const code = generateCode();
        assert.match(code, /^\d{6}$/);
        assert.ok(Number(code) >= 100000 && Number(code) <= 999999);
    }
});

test('UT-AUTH-02 [EP] issued codes expire after the OTP (3 min) and reset (10 min) lifetimes', () => {
    assert.equal(issueCode(OTP_TTL_MS, NOW).expiresAt, NOW + 3 * 60_000);
    assert.equal(issueCode(PASSWORD_RESET_TTL_MS, NOW).expiresAt, NOW + 10 * 60_000);
});

test('UT-AUTH-03 [BVA] code expiry: valid 1 ms before expiry, invalid at and after expiry', () => {
    assert.equal(isUnexpiredMatch('123456', NOW + 1, '123456', NOW), true);
    assert.equal(isUnexpiredMatch('123456', NOW, '123456', NOW), false);
    assert.equal(isUnexpiredMatch('123456', NOW - 1, '123456', NOW), false);
});

test('UT-AUTH-04 [EP] code value: wrong code, shorter/longer code, no stored code are all invalid', () => {
    const exp = NOW + 60_000;
    assert.equal(isUnexpiredMatch('123456', exp, '654321', NOW), false, 'wrong code');
    assert.equal(isUnexpiredMatch('123456', exp, '12345', NOW), false, 'too short');
    assert.equal(isUnexpiredMatch('123456', exp, '1234567', NOW), false, 'too long');
    assert.equal(isUnexpiredMatch(null, exp, '123456', NOW), false, 'no code stored (burned or never sent)');
    assert.equal(isUnexpiredMatch('123456', exp, 123456, NOW), true, 'a numeric code from JSON still matches');
    assert.equal(isUnexpiredMatch('123456', String(exp), '123456', NOW), true, 'BIGINT expiry read as a string');
});

test('UT-AUTH-05 [EP] constant-time comparison handles equal, different and different-length inputs', () => {
    assert.equal(sameCode('000111', '000111'), true);
    assert.equal(sameCode('000111', '000112'), false);
    assert.equal(sameCode('0001', '000111'), false);
});

test('UT-AUTH-06 [EP] session cookie: HttpOnly, SameSite=Strict JWT holding id, email and role (NFR-S02)', () => {
    const set = {};
    const res = { cookie: (name, value, opts) => Object.assign(set, { name, value, opts }) };
    startSession(res, { user_id: 7, email: 'p@rail.eg', role: 'passenger', password_hash: 'x' });

    assert.equal(set.name, AUTH_COOKIE);
    assert.equal(set.opts.httpOnly, true);
    assert.equal(set.opts.sameSite, 'strict');
    assert.equal(set.opts.maxAge, 30 * 60_000, 'default lifetime is 30 minutes');
    const payload = jwt.verify(set.value, process.env.JWT_ACCESS_SECRET);
    assert.deepEqual([payload.user_id, payload.email, payload.role], [7, 'p@rail.eg', 'passenger']);
    assert.equal(payload.password_hash, undefined, 'no secrets in the token');
});

test('UT-AUTH-07 [EP] logout clears the same cookie', () => {
    let cleared;
    endSession({ clearCookie: (name, opts) => { cleared = { name, opts }; } });
    assert.equal(cleared.name, AUTH_COOKIE);
    assert.equal(cleared.opts.httpOnly, true);
});

test('UT-AUTH-08 [EP] the public user view never contains the hash or any code (NFR-S01)', () => {
    const view = toPublicUser({
        user_id: 1, email: 'a@rail.eg', is_verified: 1, password_hash: '$2b$10$x',
        OTPCode: '123456', OTPCodeExpiryDate: NOW, ResetCode: '654321', ResetCodeExpiryDate: NOW,
    });
    for (const secret of ['password_hash', 'OTPCode', 'OTPCodeExpiryDate', 'ResetCode', 'ResetCodeExpiryDate'])
        assert.equal(secret in view, false, secret);
    assert.equal(view.is_verified, true, 'tinyint becomes a boolean');
});

test('UT-AUTH-09 [DT] role checks: decision table of user role × required role (FR-20, NFR-S04)', () => {
    // [rule, guard, user, expected]: 'next' = allowed, else the HTTP status thrown.
    const table = [
        ['R1', adminOnly,      undefined,                 401],
        ['R2', adminOnly,      { role: 'passenger' },     403],
        ['R3', adminOnly,      { role: 'admin' },         'next'],
        ['R4', adminOnly,      { role: 'super_admin' },   'next'],
        ['R5', superAdminOnly, { role: 'passenger' },     403],
        ['R6', superAdminOnly, { role: 'admin' },         403],
        ['R7', superAdminOnly, { role: 'super_admin' },   'next'],
        ['R8', authorizeRoles('passenger'), { role: 'passenger' }, 'next'],
    ];
    for (const [rule, guard, user, expected] of table) {
        let outcome;
        try { guard({ user }, {}, () => { outcome = 'next'; }); } catch (err) { outcome = err.statusCode; }
        assert.equal(outcome, expected, rule);
    }
});
