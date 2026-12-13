// Unit tests for the signing-secret guard (DEF-28). Technique in brackets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveJwtSecret, PUBLIC_DEMO_SECRET, MIN_SECRET_LENGTH } from '../src/config/jwtSecret.js';

const quiet = () => {};

test('UT-SEC-01 [EP] a strong configured secret is used as it is', () => {
    const strong = 'x'.repeat(MIN_SECRET_LENGTH + 8);
    assert.equal(resolveJwtSecret(strong, quiet), strong);
});

test('UT-SEC-02 [EP] a missing, empty or public demo secret is replaced by a random one, with a warning', () => {
    for (const bad of [undefined, '', PUBLIC_DEMO_SECRET]) {
        const warnings = [];
        const secret = resolveJwtSecret(bad, (m) => warnings.push(m));
        assert.notEqual(secret, bad);
        assert.ok(secret.length >= MIN_SECRET_LENGTH);
        assert.equal(warnings.length, 1);
    }
    assert.notEqual(resolveJwtSecret(undefined, quiet), resolveJwtSecret(undefined, quiet), 'random each time');
});

test('UT-SEC-03 [BVA] secret length: 31 characters replaced, 32 kept', () => {
    assert.notEqual(resolveJwtSecret('a'.repeat(MIN_SECRET_LENGTH - 1), quiet), 'a'.repeat(MIN_SECRET_LENGTH - 1));
    assert.equal(resolveJwtSecret('a'.repeat(MIN_SECRET_LENGTH), quiet), 'a'.repeat(MIN_SECRET_LENGTH));
});
