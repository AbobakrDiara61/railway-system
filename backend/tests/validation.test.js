// Unit tests: input validators (utils/validate.js) — FR-01, FR-06, FR-09, FR-21, NFR-S06.
// Each test name carries its ID and the black-box technique used:
//   [EP] equivalence partitioning, [BVA] boundary value analysis.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    requireFields, oneOf, positiveNumber, validDate,
    assertStrongPassword, assertEmail, normalizeEmail, assertNationalId, assertTextFields, isId,
} from '../src/utils/validate.js';

// Every validator throws an HttpError with status 400 on bad input.
const rejects400 = (fn) => assert.throws(fn, (err) => err.statusCode === 400);

test('UT-VAL-01 [EP] requireFields: blank, whitespace, null and undefined are missing; 0 and "x" are present', () => {
    for (const blank of ['', '   ', null, undefined])
        rejects400(() => requireFields({ a: blank }, ['a']));
    assert.doesNotThrow(() => requireFields({ a: 0, b: 'x' }, ['a', 'b']));
    assert.throws(() => requireFields({ a: 'x' }, ['a', 'b', 'c']), /b, c/, 'lists every missing field');
});

test('UT-VAL-02 [EP] oneOf: allowed value in any case is accepted and normalised; others rejected', () => {
    assert.equal(oneOf(' Credit_Card ', ['credit_card', 'cash'], 'm'), 'credit_card');
    for (const bad of ['bitcoin', '', null, undefined]) rejects400(() => oneOf(bad, ['credit_card', 'cash'], 'm'));
});

test('UT-VAL-03 [BVA] positiveNumber: 0 is rejected, the smallest positive and the max are accepted, max+1 rejected', () => {
    rejects400(() => positiveNumber(0, 'n'));
    rejects400(() => positiveNumber(-1, 'n'));
    assert.equal(positiveNumber(0.01, 'n'), 0.01);
    assert.equal(positiveNumber(1, 'n', { integer: true }), 1);
    assert.equal(positiveNumber(500, 'n', { integer: true, max: 500 }), 500);
    rejects400(() => positiveNumber(501, 'n', { integer: true, max: 500 }));
});

test('UT-VAL-04 [EP] positiveNumber: non-numbers and fractions (when whole is required) are rejected', () => {
    for (const bad of ['abc', NaN, Infinity, null, undefined]) rejects400(() => positiveNumber(bad, 'n'));
    rejects400(() => positiveNumber(1.5, 'n', { integer: true }));
    assert.equal(positiveNumber('42', 'n', { integer: true }), 42, 'numeric strings are accepted');
});

test('UT-VAL-05 [EP] validDate: ISO dates and date-times are valid; blank and garbage are not', () => {
    assert.ok(validDate('2000-01-31', 'd') instanceof Date);
    assert.ok(validDate('2026-12-20T08:30:00', 'd') instanceof Date);
    for (const bad of ['', null, 'not-a-date', '31/31/2000']) rejects400(() => validDate(bad, 'd'));
});

test('UT-VAL-06 [BVA] password length: 7 characters rejected, 8 accepted (NFR-S06)', () => {
    rejects400(() => assertStrongPassword('Abcde1!'));      // 7
    assert.doesNotThrow(() => assertStrongPassword('Abcdef1!')); // 8
});

test('UT-VAL-07 [EP] password classes: each missing character class is its own invalid partition (NFR-S06)', () => {
    const invalid = {
        'no uppercase': 'abcdefg1!',
        'no lowercase': 'ABCDEFG1!',
        'no number':    'Abcdefgh!',
        'no symbol':    'Abcdefgh1',
        'empty':        '',
        'missing':      undefined,
    };
    for (const [why, pw] of Object.entries(invalid))
        assert.throws(() => assertStrongPassword(pw), (e) => e.statusCode === 400, why);
    assert.doesNotThrow(() => assertStrongPassword('Passenger123!'));
});

test('UT-VAL-08 [EP] email: valid address accepted after normalising; malformed ones rejected', () => {
    assert.equal(normalizeEmail('  Ali@Rail.EG '), 'ali@rail.eg');
    assert.doesNotThrow(() => assertEmail(normalizeEmail('  Ali@Rail.EG ')));
    for (const bad of ['ali', 'ali@', '@rail.eg', 'ali@rail', 'a b@rail.eg', ''])
        rejects400(() => assertEmail(bad));
});

test('UT-VAL-09 [BVA] national ID length: 13 and 15 digits rejected, 14 accepted', () => {
    rejects400(() => assertNationalId('2990101123456'));   // 13
    assert.doesNotThrow(() => assertNationalId('29901011234567')); // 14
    rejects400(() => assertNationalId('299010112345678')); // 15
});

test('UT-VAL-10 [EP] national ID content: letters, inner spaces and blanks rejected; surrounding spaces trimmed', () => {
    for (const bad of ['2990101123456A', '2990101 234567', '', null]) rejects400(() => assertNationalId(bad));
    assert.doesNotThrow(() => assertNationalId(' 29901011234567 '));
    assert.doesNotThrow(() => assertNationalId(29901011234567), 'a numeric value is accepted');
});

test('UT-VAL-11 [EP] text fields: strings and numbers accepted; objects and arrays rejected (DEF-26)', () => {
    assert.doesNotThrow(() => assertTextFields({ first_name: 'Ali', phone: 1012345678, city: null }, ['first_name', 'phone', 'city', 'street']));
    rejects400(() => assertTextFields({ first_name: { nested: true } }, ['first_name']));
    rejects400(() => assertTextFields({ last_name: ['a', 'b'] }, ['last_name']));
    rejects400(() => assertTextFields({ email: true }, ['email']));
});

test('UT-VAL-12 [EP][BVA] URL ids: positive whole numbers only (DEF-27)', () => {
    for (const good of ['1', '42', '9999999999', 7]) assert.equal(isId(good), true, String(good));
    for (const bad of ['0', '-1', '01', '1.5', '1 OR 1=1', "1'", '', 'abc', '99999999999'])
        assert.equal(isId(bad), false, bad);
});
