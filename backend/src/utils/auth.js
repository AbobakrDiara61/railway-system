import jwt from 'jsonwebtoken';
import { randomInt } from 'node:crypto';

// PDF §8.3: JWT in an HTTP-only, SameSite=Strict cookie named accessToken.
export const AUTH_COOKIE = 'accessToken';

const DEFAULT_EXPIRY = '30m';
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

// JWT_EXPIRES_IN ("30m", "1h", "7d") drives both the token and the cookie lifetime.
const expiryToMs = (expiresIn) => {
    const match = String(expiresIn).match(/^(\d+)([smhd])$/);
    return match ? Number(match[1]) * UNIT_MS[match[2]] : UNIT_MS.m * 30;
};

// Secure = the browser sends the cookie over HTTPS only. On by default in
// production; COOKIE_SECURE=true/false overrides it (browsers also accept a
// Secure cookie from http://localhost, so the Docker demo works with it on).
const secureCookie = process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production';

const cookieOptions = {
    httpOnly: true,
    secure:   secureCookie,
    sameSite: 'strict',
};

/** Sign a JWT for `user` and set it as the auth cookie. */
export const startSession = (res, user) => {
    const expiresIn = process.env.JWT_EXPIRES_IN || DEFAULT_EXPIRY;
    const token = jwt.sign(
        { user_id: user.user_id, email: user.email, role: user.role },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn },
    );
    res.cookie(AUTH_COOKIE, token, { ...cookieOptions, maxAge: expiryToMs(expiresIn) });
};

export const endSession = (res) => res.clearCookie(AUTH_COOKIE, cookieOptions);

/** Cryptographically random 6-digit code (FR-04 OTP, password reset). */
export const generateCode = () => String(randomInt(100000, 1000000));

/** The user as the client may see it: never hashes or OTP secrets (NFR-S01). */
export const toPublicUser = ({ password_hash, OTPCode, OTPCodeExpiryDate, ResetCode, ResetCodeExpiryDate, ...user }) => ({
    ...user,
    is_verified: Boolean(user.is_verified),
});
