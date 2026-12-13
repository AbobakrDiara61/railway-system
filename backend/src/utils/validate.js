import validator from 'validator';
import { badRequest } from './httpError.js';

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

/** 400 listing every required field that is missing or blank. */
export const requireFields = (body, fields) => {
    const missing = fields.filter(f => isBlank(body?.[f]));
    if (missing.length > 0) throw badRequest(`Missing required field(s): ${missing.join(', ')}`);
};

/** 400 unless `value` is one of `allowed` (case-insensitive); returns the canonical value. */
export const oneOf = (value, allowed, field) => {
    const match = allowed.find(a => a === String(value ?? '').trim().toLowerCase());
    if (!match) throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
    return match;
};

/** 400 unless `value` is a positive number; returns it as a Number. */
export const positiveNumber = (value, field, { integer = false, max = Infinity } = {}) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0 || n > max || (integer && !Number.isInteger(n)))
        throw badRequest(`${field} must be a positive ${integer ? 'whole ' : ''}number${max < Infinity ? ` (max ${max})` : ''}`);
    return n;
};

/** 400 unless `value` parses as a date; returns the Date. */
export const validDate = (value, field) => {
    const d = new Date(value);
    if (isBlank(value) || Number.isNaN(d.getTime())) throw badRequest(`${field} must be a valid date/time`);
    return d;
};

// NFR-S06: min 8 chars with upper, lower, number and symbol.
export const PASSWORD_RULE = 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number and a symbol';
export const assertStrongPassword = (password) => {
    if (!password || !validator.isStrongPassword(String(password))) throw badRequest(PASSWORD_RULE);
};

export const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();
export const assertEmail = (email) => {
    if (!validator.isEmail(email)) throw badRequest('Invalid email address');
};

// Egyptian National ID: exactly 14 digits.
export const assertNationalId = (value, field = 'national_id') => {
    if (!/^\d{14}$/.test(String(value ?? '').trim())) throw badRequest(`${field} must be exactly 14 digits`);
};

// Text fields must arrive as text (a number is accepted for phone or ID fields):
// an object or array would otherwise be stored as "[object Object]" (found by ST-19).
export const assertTextFields = (body, fields) => {
    for (const field of fields) {
        const value = body[field];
        if (value != null && typeof value !== 'string' && typeof value !== 'number')
            throw badRequest(`${field} must be text`);
    }
};

// A database id in a URL: a positive whole number with no other characters (found by ST-03).
export const isId = (value) => /^[1-9]\d{0,9}$/.test(String(value));
