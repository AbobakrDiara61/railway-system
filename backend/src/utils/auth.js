import jwt from 'jsonwebtoken';

// ASSUMPTION: JWT_EXPIRES_IN env var sets token lifetime (default '30m').
// Cookie maxAge is derived from the same value so they expire together.
const parseExpiry = (expiresIn) => {
    if (!expiresIn) return 30 * 60 * 1000;
    if (typeof expiresIn === 'number') return expiresIn * 1000;
    const units = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 86400 * 1000 };
    const match = String(expiresIn).match(/^(\d+)([smhd])$/);
    if (match) return parseInt(match[1]) * (units[match[2]] || 1000);
    return 30 * 60 * 1000;
};

const generateToken = (payload) => {
    const expiresIn = process.env.JWT_EXPIRES_IN || '30m';
    return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn });
};

const createCookie = (res, name, value, maxAge) => {
    const cookieMaxAge = maxAge ?? parseExpiry(process.env.JWT_EXPIRES_IN || '30m');
    res.cookie(name, value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: cookieMaxAge,
    });
};

const setupResponse = (res, payload) => {
    const token = generateToken(payload);
    createCookie(res, 'token', token);
    return token; // returned so controllers can include it in the JSON response body
};

export { generateToken, createCookie, setupResponse };