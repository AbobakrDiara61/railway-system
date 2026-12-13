import { randomInt, timingSafeEqual } from 'node:crypto';

// One-time codes: the email-verification OTP (FR-04) and the password-reset
// code (FR-21). Both are 6 random digits, valid until an expiry timestamp, and
// compared in constant time.

/** Cryptographically random 6-digit code. */
export const generateCode = () => String(randomInt(100000, 1000000));

/** A fresh code and its expiry, `ttlMs` from `now`. */
export const issueCode = (ttlMs, now = Date.now()) => ({ code: generateCode(), expiresAt: now + ttlMs });

/** Constant-time string comparison (no timing hint about how many digits matched). */
export const sameCode = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * True when a code is stored, has not expired and equals `code`.
 * The code is valid strictly before its expiry time.
 */
export const isUnexpiredMatch = (stored, expiry, code, now = Date.now()) =>
    Boolean(stored) && Number(expiry) > now && sameCode(code, stored);
